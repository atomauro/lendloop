"use client";

import { Select } from "@/components/Select";

import { useMutation } from "convex/react";
import { useRef, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS, errorMessage, type Category, type Condition } from "@/lib/constants";
import { Dialog } from "./Dialog";
import { MediaDropzone, type ExistingMedia, type ExistingMediaUrl, type MediaPayload } from "./MediaDropzone";
import { notifyPromise, notifyWarning } from "./feedback";
import { Button, inputClass } from "./ui";

export type ListingDraft = {
  _id?: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  media?: ExistingMedia[];
  mediaUrls?: ExistingMediaUrl[];
};

export function ListingForm({
  open = true,
  initial,
  onDone,
}: {
  open?: boolean;
  initial?: ListingDraft;
  onDone: () => void;
}) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "power tools");
  const [condition, setCondition] = useState<Condition>(initial?.condition ?? "good");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const editing = Boolean(initial?._id);
  const mediaRef = useRef<MediaPayload[]>(
    (initial?.media ?? []).map((m) => ({
      ...(m.storageId ? { storageId: m.storageId } : { url: m.url }),
      kind: m.kind,
      ...(m.name ? { name: m.name } : {}),
    })),
  );
  const uploadingRef = useRef(false);

  function fail(message: string) {
    setError(message);
    notifyWarning("Check the listing details", message);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    const cleanName = name.replace(/\s+/g, " ").trim();
    const cleanDescription = description.replace(/\s+/g, " ").trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      fail("Name needs between 2 and 80 characters.");
      return;
    }
    if (cleanDescription.length < 5 || cleanDescription.length > 500) {
      fail("Short description needs between 5 and 500 characters.");
      return;
    }
    if (uploadingRef.current) {
      fail("Wait for the uploads to finish.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await notifyPromise<unknown>(
        () =>
          initial?._id
            ? update({ toolId: initial._id, name, category, condition, description, media: mediaRef.current })
            : create({ name, category, condition, description, media: mediaRef.current }),
        {
          loading: editing ? "Saving changes" : "Publishing listing",
          success: editing ? "Listing updated" : "Listing published",
          error: editing ? "Could not update listing" : "Could not publish listing",
          description: cleanName,
          successDescription: editing ? cleanName : `${cleanName} is now on the shelf.`,
        },
      );
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      mobileBack
      open={open}
      onClose={onDone}
      busy={busy}
      size="lg"
      title={editing ? "Edit listing" : "List a tool"}
      description={
        editing
          ? "Update the details your neighbors see on the board."
          : "Put a tool on the shelf. You decide who gets to borrow it."
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <MediaDropzone
            initialMedia={initial?.media ?? []}
            initialUrls={initial?.mediaUrls ?? []}
            disabled={busy}
            onChange={(media, uploading) => {
              mediaRef.current = media;
              uploadingRef.current = uploading;
            }}
          />
          <label className="label block text-ink-3">
            Name
            <input
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              data-autofocus="true"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label block text-ink-3">
              Category
              <Select value={category} onChange={(e) => setCategory(e.target.value as Category)} className={inputClass}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </label>
            <label className="label block text-ink-3">
              Condition
              <Select value={condition} onChange={(e) => setCondition(e.target.value as Condition)} className={inputClass}>
                {CONDITIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </label>
          </div>
          <label className="label block text-ink-3">
            Short description
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClass}
            />
          </label>
        </fieldset>
        {error && (
          <p role="alert" className="rounded-lg border border-bad-border bg-bad-bg px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
          <Button variant="secondary" onClick={onDone} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {editing ? "Save changes" : "Publish listing"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
