import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const MAX_MEDIA_ITEMS = 5;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/webm"] as const;

/** Public hosts allowed for external (royalty-free / public-domain) demo media. */
export const EXTERNAL_MEDIA_HOSTS = ["upload.wikimedia.org"] as const;

export type MediaKind = "image" | "video";
export type MediaItem = { storageId?: Id<"_storage">; url?: string; kind: MediaKind; name?: string };
export type MediaUrl = { storageId?: Id<"_storage">; url: string; kind: MediaKind; name?: string };

export function kindForContentType(contentType: string | null | undefined): MediaKind | null {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if ((IMAGE_TYPES as readonly string[]).includes(type)) return "image";
  if ((VIDEO_TYPES as readonly string[]).includes(type)) return "video";
  return null;
}

const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|.*\.internal|\d{1,3}(\.\d{1,3}){3}|\[.*\])$/i;

/**
 * True only for https URLs on an allowlisted public media host, without credentials,
 * custom ports, IP literals, or local/private hosts. Only raster photos and MP4/WebM
 * clips under /wikipedia/commons/ pass; SVG, HTML, and script files are rejected.
 */
export function isAllowedExternalMediaUrl(raw: string, kind?: MediaKind): boolean {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c <= 32 || c === 92 || c === 127) return false;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  if (PRIVATE_HOST.test(host)) return false;
  if (!(EXTERNAL_MEDIA_HOSTS as readonly string[]).includes(host)) return false;
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return false;
  }
  if (!path.startsWith("/wikipedia/commons/") || path.includes("..")) return false;
  const lower = path.toLowerCase();
  if (/\.(svgz?|html?|xhtml|xml|js|mjs|pdf)$/.test(lower)) return false;
  const image = /\.(jpe?g|png|webp)$/.test(lower);
  const video = /\.(mp4|webm)$/.test(lower);
  if (kind === "image") return image;
  if (kind === "video") return video;
  return image || video;
}

/**
 * Checks every attached item. Uploaded files are checked against storage metadata:
 * they must exist, be an allowed type, match the declared kind, and stay within the
 * size limit for that kind. External URLs must be https on an allowlisted host.
 */
export async function validateMedia(ctx: MutationCtx, media: MediaItem[] | undefined): Promise<MediaItem[] | undefined> {
  if (media === undefined) return undefined;
  if (media.length > MAX_MEDIA_ITEMS) {
    throw new ConvexError(`A listing can have at most ${MAX_MEDIA_ITEMS} photos or videos.`);
  }
  const seen = new Set<string>();
  const clean: MediaItem[] = [];
  for (const item of media) {
    const name = item.name?.replace(/\s+/g, " ").trim().slice(0, 120);
    if (item.storageId && item.url) throw new ConvexError("A media item cannot be both uploaded and linked.");
    if (item.url && !item.storageId) {
      if (!isAllowedExternalMediaUrl(item.url, item.kind)) {
        throw new ConvexError("Linked media must be an https photo or video from an approved media host.");
      }
      if (seen.has(item.url)) throw new ConvexError("The same file was attached twice.");
      seen.add(item.url);
      clean.push({ url: item.url, kind: item.kind, ...(name ? { name } : {}) });
      continue;
    }
    if (!item.storageId) throw new ConvexError("A media item is missing its file.");
    if (seen.has(item.storageId)) throw new ConvexError("The same file was attached twice.");
    seen.add(item.storageId);
    const meta = await ctx.storage.getMetadata(item.storageId);
    if (!meta) throw new ConvexError("One of the uploaded files could not be found. Upload it again.");
    const kind = kindForContentType(meta.contentType);
    if (!kind) throw new ConvexError("Only JPG, PNG, or WebP photos and MP4 or WebM videos are allowed.");
    if (kind !== item.kind) throw new ConvexError("A file's type does not match what was uploaded.");
    const limit = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (meta.size > limit) {
      throw new ConvexError(kind === "image" ? "Photos can be at most 8 MB." : "Videos can be at most 25 MB.");
    }
    clean.push({ storageId: item.storageId, kind, ...(name ? { name } : {}) });
  }
  return clean;
}

/** Resolves signed URLs (or passes through approved external URLs) so the UI can render media directly. */
export async function resolveMedia(ctx: QueryCtx, tool: Doc<"tools">): Promise<MediaUrl[]> {
  const out: MediaUrl[] = [];
  for (const item of tool.media ?? []) {
    if (item.storageId) {
      const url = await ctx.storage.getUrl(item.storageId);
      if (!url) continue;
      out.push({ storageId: item.storageId, url, kind: item.kind, ...(item.name ? { name: item.name } : {}) });
    } else if (item.url && isAllowedExternalMediaUrl(item.url, item.kind)) {
      out.push({ url: item.url, kind: item.kind, ...(item.name ? { name: item.name } : {}) });
    }
  }
  return out;
}

/**
 * Deletes stored files that were detached from a listing during an edit.
 * A file is only removed once no other listing (including removed, restorable ones)
 * still references it, so shared or restorable media is never lost.
 * Soft-deleted listings keep their files so an admin can restore them intact.
 */
export async function deleteDetachedMedia(ctx: MutationCtx, before: MediaItem[] | undefined, after: MediaItem[] | undefined) {
  if (!before) return;
  const keep = new Set((after ?? []).map((m) => m.storageId).filter(Boolean));
  const candidates = [...new Set(before.map((m) => m.storageId).filter((id): id is Id<"_storage"> => !!id && !keep.has(id)))];
  if (candidates.length === 0) return;
  const tools = await ctx.db.query("tools").collect();
  const referenced = new Set<string>();
  for (const tool of tools) {
    for (const m of tool.media ?? []) if (m.storageId) referenced.add(m.storageId);
  }
  for (const storageId of candidates) {
    if (referenced.has(storageId)) continue;
    try {
      await ctx.storage.delete(storageId);
    } catch {
      // Already gone; nothing to clean up.
    }
  }
}
