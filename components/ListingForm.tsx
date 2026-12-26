"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS, errorMessage, type Category, type Condition } from "@/lib/constants";
import { Button, inputClass } from "./ui";

export type ListingDraft = {
  _id?: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
};

export function ListingForm({ initial, onDone }: { initial?: ListingDraft; onDone: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "power tools");
  const [condition, setCondition] = useState<Condition>(initial?.condition ?? "good");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (initial?._id) await update({ toolId: initial._id, name, category, condition, description });
      else await create({ name, category, condition, description });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-ink/10 bg-white p-4">
      <h3 className="font-medium">{initial?._id ? "Edit listing" : "List a tool"}</h3>
      <label className="block text-xs text-ink/70">
        Name
        <input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-ink/70">
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)} className={inputClass}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-ink/70">
          Condition
          <select value={condition} onChange={(e) => setCondition(e.target.value as Condition)} className={inputClass}>
            {CONDITIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-xs text-ink/70">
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
      {error && <p className="text-xs text-clay">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {initial?._id ? "Save changes" : "Publish listing"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
