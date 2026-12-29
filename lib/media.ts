/** Client-side checks for listing photos and short videos. The server re-checks storage metadata. */

export const MAX_MEDIA_ITEMS = 5;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const VIDEO_TYPES = ["video/mp4", "video/webm"];
export const ACCEPT_MEDIA = [...IMAGE_TYPES, ...VIDEO_TYPES].join(",");

export type MediaKind = "image" | "video";

export function kindOfFile(file: { type: string; name: string }): MediaKind | null {
  const type = file.type.toLowerCase();
  if (IMAGE_TYPES.includes(type)) return "image";
  if (VIDEO_TYPES.includes(type)) return "video";
  if (!type) {
    const name = file.name.toLowerCase();
    if (/\.(jpe?g|png|webp)$/.test(name)) return "image";
    if (/\.(mp4|webm)$/.test(name)) return "video";
  }
  return null;
}

export function contentTypeFor(file: { type: string; name: string }, kind: MediaKind): string {
  if (file.type) return file.type;
  const name = file.name.toLowerCase();
  if (kind === "video") return name.endsWith(".webm") ? "video/webm" : "video/mp4";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

/** Returns an error message, or null when the file can be uploaded. */
export function validateMediaFile(file: { type: string; name: string; size: number }): string | null {
  const kind = kindOfFile(file);
  if (!kind) return `${file.name}: only JPG, PNG, or WebP photos and MP4 or WebM videos are allowed.`;
  if (kind === "image" && file.size > MAX_IMAGE_BYTES) return `${file.name}: photos can be at most 8 MB.`;
  if (kind === "video" && file.size > MAX_VIDEO_BYTES) return `${file.name}: videos can be at most 25 MB.`;
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export {
  wikimediaThumbnail,
  standardWikimediaWidth,
  responsiveImage,
  videoPoster,
  optimizedVideo,
  CARD_IMAGE_SIZES,
  DETAIL_IMAGE_SIZES,
  FULLSCREEN_IMAGE_SIZES,
  THUMB_IMAGE_SIZES,
  type ResponsiveImage,
} from "../convex/lib/wikimedia.ts";

export const MAX_UPLOAD_EDGE = 1600;
export const IMAGE_QUALITY = 0.82;

export function compressedDimensions(width: number, height: number, maxEdge = MAX_UPLOAD_EDGE) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Invalid image dimensions.");
  }
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function compressionSavings(original: number, compressed: number): number {
  if (original <= 0 || compressed >= original) return 0;
  return Math.max(1, Math.round((1 - compressed / original) * 100));
}

export function compressedFileName(name: string, type: string): string {
  const ext = type === "image/webp" ? "webp" : "jpg";
  const stem = name.replace(/\.[^.]+$/, "") || "photo";
  return `${stem.slice(0, 120 - ext.length - 1)}.${ext}`;
}

export function swipeDelta(dx: number, dy: number, velocityX = 0, width = 390): -1 | 0 | 1 {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < 12 || ax <= ay * 1.2) return 0;
  const distance = Math.min(80, Math.max(40, width * 0.16));
  const flick = ax >= 20 && Math.abs(velocityX) >= 450 && Math.sign(velocityX) === Math.sign(dx);
  if (ax < distance && !flick) return 0;
  return dx < 0 ? 1 : -1;
}

export function shouldDismiss(dx: number, dy: number, velocityY = 0): boolean {
  if (dy <= 0 || dy <= Math.abs(dx) * 1.2) return false;
  return dy >= 100 || (dy >= 30 && velocityY >= 600);
}

export function adjacentIndices(index: number, count: number): number[] {
  if (count < 2 || index < 0) return [];
  return [...new Set([(index - 1 + count) % count, (index + 1) % count])].filter((i) => i !== index);
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, IMAGE_QUALITY));
}

/** Preserve animated WebP and APNG files instead of flattening them to one frame. */
async function isAnimated(file: File, type: string): Promise<boolean> {
  if (type !== "image/webp" && type !== "image/png") return false;
  const b = new Uint8Array(await file.arrayBuffer());
  const tag = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  if (type === "image/webp") {
    return b.length >= 21 && tag(0) === "RIFF" && tag(8) === "WEBP" && tag(12) === "VP8X" && (b[20] & 0x02) !== 0;
  }
  for (let i = 8; i + 8 <= b.length; ) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const t = tag(i + 4);
    if (t === "acTL") return true;
    if (t === "IDAT" || t === "IEND") return false;
    i += 12 + len;
  }
  return false;
}

/** Validate first, then resize and re-encode on an offscreen canvas. Videos pass through unchanged. */
export async function compressMediaFile(file: File): Promise<File> {
  const problem = validateMediaFile(file);
  if (problem) throw new Error(problem);
  if (kindOfFile(file) !== "image" || typeof document === "undefined") return file;

  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    const type = contentTypeFor(file, "image").toLowerCase();
    if (await isAnimated(file, type)) return file;

    let source: HTMLImageElement | ImageBitmap;
    let width: number;
    let height: number;
    if (typeof createImageBitmap === "function") {
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch {
        bitmap = null;
      }
    }
    if (bitmap) {
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
    } else {
      objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.decoding = "async";
      image.src = objectUrl;
      await image.decode();
      source = image;
      width = image.naturalWidth;
      height = image.naturalHeight;
    }

    const size = compressedDimensions(width, height);
    canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, size.width, size.height);

    let blob = await encode(canvas, "image/webp");
    if (!blob || blob.type !== "image/webp") {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.globalCompositeOperation = "source-over";
      blob = await encode(canvas, "image/jpeg");
    }
    if (!blob || (blob.type !== "image/webp" && blob.type !== "image/jpeg") || blob.size === 0 || blob.size >= file.size) {
      return file;
    }
    const result = new File([blob], compressedFileName(file.name, blob.type), {
      type: blob.type,
      lastModified: file.lastModified,
    });
    if (validateMediaFile(result)) throw new Error("Compressed image failed validation.");
    return result;
  } catch {
    // If the browser cannot decode the image, the existing server-side checks still apply.
    return file;
  } finally {
    bitmap?.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
