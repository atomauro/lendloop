"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage, formatDate, timeAgo, type Category, type Condition } from "@/lib/constants";
import { ListingForm, type ListingDraft } from "./ListingForm";
import { Badge, Button, Card, Empty, statusTone } from "./ui";

function useAction() {
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return { error, run };
}

export function MyListings() {
  const listings = useQuery(api.tools.myListings, {});
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<ListingDraft | "new" | null>(null);
  const { error, run } = useAction();

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">My listings</h2>
        {editing === null && <Button onClick={() => setEditing("new")}>List a tool</Button>}
      </div>
      {editing !== null && (
        <ListingForm initial={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />
      )}
      {error && <p className="text-sm text-clay">{error}</p>}
      {listings === undefined ? (
        <p className="text-sm text-ink/60">Loading...</p>
      ) : listings.length === 0 ? (
        <Empty>You have not listed any tools yet.</Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {listings.map((tool) => (
            <li key={tool._id}>
              <Card className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{tool.name}</p>
                    <p className="text-xs uppercase tracking-wide text-moss">{tool.category}</p>
                  </div>
                  <Badge tone={statusTone(tool.availability)}>{tool.availability}</Badge>
                </div>
                <p className="text-sm text-ink/70">{tool.description}</p>
                <p className="text-xs text-ink/60">Condition: {tool.condition}</p>
                <div className="flex gap-2 pt-1">
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setEditing({
                        _id: tool._id,
                        name: tool.name,
                        category: tool.category as Category,
                        condition: tool.condition as Condition,
                        description: tool.description,
                      })
                    }
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (confirm(`Delete "${tool.name}"?`)) run(() => remove({ toolId: tool._id }));
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function MyRequests() {
  const requests = useQuery(api.requests.myRequests, {});
  const cancel = useMutation(api.requests.cancel);
  const { error, run } = useAction();

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">My requests</h2>
      {error && <p className="text-sm text-clay">{error}</p>}
      {requests === undefined ? (
        <p className="text-sm text-ink/60">Loading...</p>
      ) : requests.length === 0 ? (
        <Empty>You have not asked to borrow anything yet.</Empty>
      ) : (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r._id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{r.toolName}</p>
                  <p className="text-xs text-ink/60">
                    {formatDate(r.startDate)} to {formatDate(r.endDate)} · from {r.lenderName}
                    {r.loanStatus === "returned" ? " · returned" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  {r.status === "pending" && (
                    <Button variant="secondary" onClick={() => run(() => cancel({ requestId: r._id }))}>
                      Cancel
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function IncomingRequests() {
  const requests = useQuery(api.requests.incomingRequests, {});
  const approve = useMutation(api.requests.approve);
  const decline = useMutation(api.requests.decline);
  const { error, run } = useAction();

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Incoming requests</h2>
      {error && <p className="text-sm text-clay">{error}</p>}
      {requests === undefined ? (
        <p className="text-sm text-ink/60">Loading...</p>
      ) : requests.length === 0 ? (
        <Empty>No one has asked to borrow your tools yet.</Empty>
      ) : (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r._id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">
                    {r.borrowerName} wants {r.toolName}
                  </p>
                  <p className="text-xs text-ink/60">
                    {formatDate(r.startDate)} to {formatDate(r.endDate)}
                  </p>
                  {r.message && <p className="mt-1 text-sm text-ink/70">&ldquo;{r.message}&rdquo;</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  {r.status === "pending" && (
                    <>
                      <Button onClick={() => run(() => approve({ requestId: r._id }))}>Approve</Button>
                      <Button variant="danger" onClick={() => run(() => decline({ requestId: r._id }))}>
                        Decline
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LoanActivity({
  activity,
}: {
  activity: { kind: string; status: string; summary: string; at: number }[];
}) {
  if (activity.length === 0) return null;
  return (
    <ul className="mt-2 space-y-0.5 border-t border-ink/5 pt-2 text-xs text-ink/60">
      {activity.map((a, i) => (
        <li key={i} className={a.status === "failed" ? "text-clay" : ""}>
          {a.summary} · {timeAgo(a.at)}
        </li>
      ))}
    </ul>
  );
}

export function MyLoans() {
  const loans = useQuery(api.loans.myLoans, {});
  const markReturned = useMutation(api.loans.markReturned);
  const { error, run } = useAction();

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Loans</h2>
      {error && <p className="text-sm text-clay">{error}</p>}
      {loans === undefined ? (
        <p className="text-sm text-ink/60">Loading...</p>
      ) : loans.length === 0 ? (
        <Empty>No loans yet. Approved requests show up here.</Empty>
      ) : (
        <ul className="space-y-2">
          {loans.map((loan) => (
            <li key={`${loan._id}-${loan.role}`}>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{loan.toolName}</p>
                    <p className="text-xs text-ink/60">
                      {loan.role === "lender" ? `Lent to ${loan.borrowerName}` : `Borrowed from ${loan.lenderName}`} ·{" "}
                      {formatDate(loan.startDate)} to {formatDate(loan.endDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {loan.overdue && <Badge tone="bad">overdue</Badge>}
                    <Badge tone={loan.status === "returned" ? "good" : "neutral"}>{loan.status}</Badge>
                    {loan.status === "active" && loan.role === "lender" && (
                      <Button onClick={() => run(() => markReturned({ loanId: loan._id as Id<"loans"> }))}>
                        Mark returned
                      </Button>
                    )}
                  </div>
                </div>
                <LoanActivity activity={loan.activity} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
