"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, errorMessage, type Category } from "@/lib/constants";
import { Badge, Button, Card, Empty, inputClass, statusTone } from "./ui";

export function AllTools() {
  const [category, setCategory] = useState<Category | "">("");
  const tools = useQuery(api.tools.listAll, category ? { category } : {});
  const [requesting, setRequesting] = useState<Id<"tools"> | null>(null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="category" className="text-sm text-ink/70">
          Category
        </label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | "")}
          className="rounded-lg border border-ink/15 bg-white px-3 py-1.5 text-sm"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {tools === undefined ? (
        <p className="text-sm text-ink/60">Loading tools...</p>
      ) : tools.length === 0 ? (
        <Empty>No tools in this category yet.</Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {tools.map((tool) => (
            <li key={tool._id}>
              <Card className="h-full space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{tool.name}</p>
                    <p className="text-xs uppercase tracking-wide text-moss">{tool.category}</p>
                  </div>
                  <Badge tone={statusTone(tool.availability)}>{tool.availability}</Badge>
                </div>
                <p className="text-sm text-ink/70">{tool.description}</p>
                <p className="text-xs text-ink/60">
                  Condition: {tool.condition} · Lent by {tool.isMine ? "you" : tool.ownerName}
                  {tool.ownerTrusted ? " · Trusted lender" : ""}
                </p>
                {!tool.isMine && (
                  <div className="pt-1">
                    {requesting === tool._id ? (
                      <BorrowForm toolId={tool._id} onDone={() => setRequesting(null)} />
                    ) : (
                      <Button variant="secondary" onClick={() => setRequesting(tool._id)}>
                        Request to borrow
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BorrowForm({ toolId, onDone }: { toolId: Id<"tools">; onDone: () => void }) {
  const create = useMutation(api.requests.create);
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await create({ toolId, startDate, endDate, message: message || undefined });
      setSent(true);
      setTimeout(onDone, 1200);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p className="text-sm text-moss">Request sent. The owner will review it.</p>;

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg bg-sand p-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-ink/70">
          From
          <input type="date" required min={today} value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
        </label>
        <label className="text-xs text-ink/70">
          Until
          <input type="date" required min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
        </label>
      </div>
      <input
        type="text"
        maxLength={300}
        placeholder="Optional note for the owner"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        className={inputClass}
      />
      {error && <p className="text-xs text-clay">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          Send request
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
