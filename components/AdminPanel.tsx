"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatDate } from "@/lib/constants";
import { LoanActivity } from "./MyViews";
import { Badge, Button, Card, Empty } from "./ui";

export function AdminPanel() {
  const listings = useQuery(api.tools.adminListAll, {});
  const loans = useQuery(api.loans.adminAllLoans, {});
  const neighbors = useQuery(api.users.listNeighbors, {});
  const remove = useMutation(api.tools.remove);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <section className="space-y-8">
      <h2 className="text-lg font-semibold">Admin</h2>
      {error && <p className="text-sm text-clay">{error}</p>}

      <div className="space-y-3">
        <h3 className="font-medium">All listings</h3>
        {listings === undefined ? (
          <p className="text-sm text-ink/60">Loading...</p>
        ) : listings.length === 0 ? (
          <Empty>No listings.</Empty>
        ) : (
          <ul className="space-y-2">
            {listings.map((t) => (
              <li key={t._id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{t.name}</p>
                    <p className="text-xs text-ink/60">
                      {t.category} · {t.ownerName}
                    </p>
                  </div>
                  {t.removed ? (
                    <Badge>{t.removedByAdmin ? "removed by admin" : "deleted"}</Badge>
                  ) : (
                    <Button
                      variant="danger"
                      onClick={() => {
                        if (confirm(`Remove "${t.name}"?`)) run(() => remove({ toolId: t._id }));
                      }}
                    >
                      Remove listing
                    </Button>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="font-medium">All loans</h3>
        {loans === undefined ? (
          <p className="text-sm text-ink/60">Loading...</p>
        ) : loans.length === 0 ? (
          <Empty>No loans.</Empty>
        ) : (
          <ul className="space-y-2">
            {loans.map((loan) => (
              <li key={loan._id}>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{loan.toolName}</p>
                      <p className="text-xs text-ink/60">
                        {loan.lenderName} to {loan.borrowerName} · {formatDate(loan.startDate)} to {formatDate(loan.endDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {loan.overdue && <Badge tone="bad">overdue</Badge>}
                      <Badge tone={loan.status === "returned" ? "good" : "neutral"}>{loan.status}</Badge>
                      {loan.status === "active" && (
                        <Button variant="secondary" onClick={() => run(() => markReturned({ loanId: loan._id }))}>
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
      </div>

      <div className="space-y-3">
        <h3 className="font-medium">Neighbors</h3>
        {neighbors === undefined ? (
          <p className="text-sm text-ink/60">Loading...</p>
        ) : (
          <ul className="space-y-2">
            {neighbors.map((n) => (
              <li key={n._id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{n.name}</p>
                    <p className="text-xs text-ink/60">
                      {n.role} · {n.listingCount} listing{n.listingCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.trustedLender && <Badge tone="good">Trusted lender</Badge>}
                    <Button
                      variant="secondary"
                      onClick={() => run(() => setTrusted({ userId: n._id, trusted: !n.trustedLender }))}
                    >
                      {n.trustedLender ? "Remove trusted" : "Mark as Trusted Lender"}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
