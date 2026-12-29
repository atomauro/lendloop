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
