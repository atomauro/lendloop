"use client";

import { useMutation } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CloudUpload, Image as ImageIcon, Star, Trash, Video, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import { MediaContent } from "./MediaContent";
import type { Id } from "@/convex/_generated/dataModel";
import {
  ACCEPT_MEDIA,
  compressMediaFile,
  compressionSavings,
  formatBytes,
  MAX_MEDIA_ITEMS,
  contentTypeFor,
  kindOfFile,
  validateMediaFile,
  type MediaKind,
} from "@/lib/media";

export type MediaPayload = { storageId?: Id<"_storage">; url?: string; kind: MediaKind; name?: string };

type Item = {
  key: string;
  kind: MediaKind;
  name: string;
  preview: string;
  local: boolean;
  storageId?: Id<"_storage">;
  url?: string;
  progress: number;
  status: "uploading" | "ready" | "error";
  phase?: "compressing" | "uploading";
  originalSize?: number;
  uploadedSize?: number;
};

export type ExistingMedia = { storageId?: Id<"_storage">; url?: string; kind: MediaKind; name?: string };
export type ExistingMediaUrl = { storageId?: Id<"_storage">; url: string; kind: MediaKind; name?: string };

let counter = 0;
const nextKey = () => `media-${Date.now()}-${counter++}`;

function uploadWithProgress(url: string, file: File, contentType: string, onProgress: (p: number) => void) {
  return new Promise<Id<"_storage">>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { storageId: Id<"_storage"> };
          resolve(data.storageId);
        } catch {
          reject(new Error("Upload response was not valid."));
        }
      } else {
        reject(new Error("Upload failed."));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    xhr.send(file);
  });
}

export function MediaDropzone({
  initialMedia = [],
  initialUrls = [],
  disabled = false,
  onChange,
}: {
  initialMedia?: ExistingMedia[];
  initialUrls?: ExistingMediaUrl[];
  disabled?: boolean;
  onChange: (media: MediaPayload[], uploading: boolean) => void;
}) {
  const generateUploadUrl = useMutation(api.tools.generateUploadUrl);
  const reduce = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [items, setItems] = useState<Item[]>(() =>
    initialMedia.map((m, i) => ({
      key: nextKey(),
      kind: m.kind,
      name: m.name ?? (m.kind === "video" ? "Video" : "Photo"),
      preview: initialUrls[i]?.url ?? initialUrls.find((u) => u.storageId && u.storageId === m.storageId)?.url ?? m.url ?? "",
      local: false,
      storageId: m.storageId,
      url: m.storageId ? undefined : m.url,
      progress: 100,
      status: "ready" as const,
    })),
  );
  const itemsRef = useRef(items);
  const objectUrls = useRef(new Map<string, string>());
  const removed = useRef(new Set<string>());
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const ready = items.filter((i) => i.status === "ready");
    onChange(
      ready.map((i) => ({
        ...(i.storageId ? { storageId: i.storageId } : { url: i.url }),
        kind: i.kind,
        ...(i.name ? { name: i.name } : {}),
      })),
      items.some((i) => i.status === "uploading"),
    );
    // Parent stores the latest list; only re-run when items change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      for (const url of urls.keys()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  function patch(key: string, next: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...next } : i)));
  }

  async function addFiles(files: File[]) {
    if (disabled || files.length === 0) return;
    const room = MAX_MEDIA_ITEMS - itemsRef.current.length;
    if (room <= 0) {
      sileo.warning({ title: "Gallery is full", description: `Up to ${MAX_MEDIA_ITEMS} photos or videos per listing.` });
      return;
    }
    const accepted: { file: File; kind: MediaKind }[] = [];
    for (const file of files) {
      const problem = validateMediaFile(file);
      if (problem) {
        sileo.error({ title: "File not added", description: problem });
        continue;
      }
      accepted.push({ file, kind: kindOfFile(file)! });
    }
    if (accepted.length > room) {
      sileo.warning({
        title: "Some files were skipped",
        description: `Up to ${MAX_MEDIA_ITEMS} photos or videos per listing.`,
      });
    }
    const batch = accepted.slice(0, room).map(({ file, kind }) => {
      const key = nextKey();
      const preview = URL.createObjectURL(file);
      objectUrls.current.set(preview, key);
      return { file, kind, key, preview };
    });
    // Queue every selected file immediately so the parent form waits for the whole batch.
    setItems((prev) => [
      ...prev,
      ...batch.map(({ file, kind, key, preview }): Item => ({
        key, kind, name: file.name.slice(0, 120), preview, local: true, progress: 0,
        status: "uploading", phase: kind === "image" ? "compressing" : "uploading",
      })),
    ]);
    for (const { file, kind, key, preview } of batch) {
      if (removed.current.has(key)) continue;
      try {
        const prepared = kind === "image" ? await compressMediaFile(file) : file;
        if (removed.current.has(key)) continue;
        const problem = validateMediaFile(prepared);
        if (problem) throw new Error(problem);

        let nextPreview = preview;
        if (prepared !== file) {
          nextPreview = URL.createObjectURL(prepared);
          objectUrls.current.set(nextPreview, key);
        }
        patch(key, {
          preview: nextPreview,
          phase: "uploading",
          originalSize: file.size,
          uploadedSize: prepared.size,
        });
        if (nextPreview !== preview) {
          requestAnimationFrame(() => {
            URL.revokeObjectURL(preview);
            objectUrls.current.delete(preview);
          });
        }

        const uploadUrl = await generateUploadUrl({});
        if (removed.current.has(key)) continue;
        const storageId = await uploadWithProgress(uploadUrl, prepared, contentTypeFor(prepared, kind), (p) =>
          patch(key, { progress: p }),
        );
        patch(key, { storageId, progress: 100, status: "ready" });
        sileo.success({ title: kind === "video" ? "Video uploaded" : "Photo uploaded", description: file.name, duration: 2200 });
      } catch {
        patch(key, { status: "error" });
        sileo.error({ title: "Upload failed", description: `${file.name} could not be uploaded. Remove it and try again.` });
      }
    }
  }

  function remove(key: string) {
    removed.current.add(key);
    for (const [url, owner] of objectUrls.current) {
      if (owner === key) {
        URL.revokeObjectURL(url);
        objectUrls.current.delete(url);
      }
    }
    setItems((prev) => {
      return prev.filter((i) => i.key !== key);
    });
  }

  function makeCover(key: string) {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx <= 0) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.unshift(item);
      return next;
    });
  }

  function move(key: string, delta: number) {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      const to = idx + delta;
      if (idx < 0 || to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[to]] = [next[to], next[idx]];
      return next;
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="label text-ink-3">Photos & short videos</p>
        <p className="mono text-[0.68rem] text-ink-3">
          {items.length}/{MAX_MEDIA_ITEMS}
        </p>
      </div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Add photos or videos. Drag files here or press Enter to browse."
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void addFiles(Array.from(e.dataTransfer.files));
        }}
        className={`dropzone ${dragOver ? "is-over" : ""} ${disabled ? "opacity-60" : ""}`}
      >
        <motion.span
          animate={reduce ? undefined : { y: dragOver ? -4 : 0 }}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-rule bg-elev text-acc"
        >
          <CloudUpload className="h-5 w-5" aria-hidden="true" />
        </motion.span>
        <span className="text-sm font-semibold text-ink">Drag photos or a short clip here</span>
        <span className="mono text-[0.68rem] text-ink-3">or click to browse · JPG, PNG, WebP up to 8 MB · MP4, WebM up to 25 MB</span>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_MEDIA}
          multiple
          className="sr-only"
          tabIndex={-1}
          disabled={disabled}
          onChange={(e) => {
            void addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" aria-label="Listing media">
          <AnimatePresence initial={false}>
            {items.map((item, i) => (
              <motion.li
                layout
                key={item.key}
                initial={reduce ? false : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, scale: 0.9 }}
                className="media-thumb group relative aspect-[4/3] overflow-hidden rounded-lg border border-rule bg-panel"
              >
                {item.preview ? (
                  <MediaContent
                    item={{ url: item.preview, kind: item.kind, name: item.name }}
                    title={item.name}
                    thumbnail
                    sizes="(max-width: 639px) 50vw, 240px"
                    width={500}
                    widths={[500]}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-ink-3">
                    <ImageIcon className="h-6 w-6" aria-hidden="true" />
                  </div>
                )}
                <span className="media-chip absolute left-1.5 top-1.5 z-10">
                  {item.kind === "video" ? <Video className="h-3 w-3" aria-hidden="true" /> : <ImageIcon className="h-3 w-3" aria-hidden="true" />}
                  {i === 0 ? "Cover" : i + 1}
                </span>
                {item.status === "uploading" && (
                  <div className="absolute inset-x-0 bottom-0 z-10 bg-black/60 px-2 py-1.5">
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/30" role="progressbar"
                      aria-label={`Uploading ${item.name}`} aria-valuemin={0} aria-valuemax={100}
                      aria-valuenow={item.phase === "compressing" ? undefined : item.progress}>
                      <div className="h-full rounded-full bg-white transition-[width] motion-reduce:transition-none" style={{ width: `${item.progress}%` }} />
                    </div>
                    <p className="mono mt-1 text-[0.62rem] text-white">
                      {item.phase === "compressing" ? "Optimizing photo…" : `Uploading ${item.progress}%`}
                    </p>
                  </div>
                )}
                {item.status === "ready" && item.originalSize !== undefined && item.uploadedSize !== undefined && (
                  <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/60 px-2 py-1 text-[0.62rem] leading-tight text-white backdrop-blur-sm">
                    {item.kind === "image" && item.uploadedSize < item.originalSize
                      ? `${formatBytes(item.originalSize)} → ${formatBytes(item.uploadedSize)} · ${compressionSavings(item.originalSize, item.uploadedSize)}% saved`
                      : formatBytes(item.uploadedSize)}
                  </p>
                )}
                {item.status === "error" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-bad-bg text-xs font-semibold text-bad">
                    Upload failed
                  </div>
                )}
                <div className="absolute right-1.5 top-1.5 z-10 flex gap-1">
                  {i !== 0 && (
                    <button
                      type="button"
                      onClick={() => makeCover(item.key)}
                      disabled={disabled}
                      aria-label={`Make ${item.name} the cover`}
                      title="Make cover"
                      className="thumb-action"
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(item.key)}
                    disabled={disabled}
                    aria-label={`Remove ${item.name}`}
                    title="Remove"
                    className="thumb-action"
                  >
                    <Trash className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                {items.length > 1 && (
                  <div className="absolute inset-x-1.5 top-10 z-10 flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
                    <button type="button" className="thumb-action" onClick={() => move(item.key, -1)} disabled={disabled || i === 0} aria-label="Move earlier">
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="thumb-action"
                      onClick={() => move(item.key, 1)}
                      disabled={disabled || i === items.length - 1}
                      aria-label="Move later"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <p className="mono text-[0.66rem] text-ink-3">The first item is the cover. Use the star to promote another.</p>
    </div>
  );
}
