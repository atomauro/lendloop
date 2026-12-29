"use client";

import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDate, timeAgo, type Category, type Condition } from "@/lib/constants";
import { CategoryIcon } from "./CategoryIcon";
import { ReviewDialog } from "./ReviewDialog";
import { LikeButton, RatingBadge, Stars } from "./SocialBits";
import { ToolCover } from "./ToolCover";
import { ArrowLeftRight, Hand, Inbox, Library, Plus, Star } from "lucide-react";
import { ListingForm, type ListingDraft } from "./ListingForm";
import { LedgerSkeleton, ToolCardsSkeleton } from "./Skeletons";
import { EmptyState } from "./EmptyState";
import { KycCard } from "./KycCard";
import { VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar, UserPreviewCard } from "./UserPreviewCard";
import { Badge, Button, Card, SectionTitle, statusTone } from "./ui";
import { useActions } from "./useActions";
import { LoanTimeline, PickupWindowPill } from "./LoanTimeline";
import { useRouter, useSearchParams } from "next/navigation";

function ActionError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg border border-bad-border bg-bad-bg px-3 py-2 text-sm text-bad">
      {error}
    </p>
  );
}

export function MyListings() {
  const listings = useQuery(api.tools.myListings, {});
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<ListingDraft | "new" | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const { error, ask, dialog } = useActions();
  const reduce = useReducedMotion();

  function openForm(next: ListingDraft | "new") {
    setEditing(next);
    setFormSession((n) => n + 1);
    setFormOpen(true);
  }

  return (
    <section className="space-y-5">
      <SectionTitle className="hidden md:!flex" meta={listings ? `${listings.length} of yours` : undefined}>My listings</SectionTitle>
      <KycCard />
      <div className="hidden items-center justify-end md:flex">
        <Button onClick={() => openForm("new")}>+ List a tool</Button>
      </div>
      {editing !== null && (
        <ListingForm
          key={formSession}
          open={formOpen}
          initial={editing === "new" ? undefined : editing}
          onDone={() => setFormOpen(false)}
        />
      )}
      {dialog}
      <ActionError error={error} />
      {listings === undefined ? (
        <ToolCardsSkeleton variant="mine" label="Loading your listings…" />
      ) : listings.length === 0 ? (
        <EmptyState
          icon={Library}
          title="You have not listed any tools yet"
          description="Share something that sits unused in your garage. Neighbors can ask for the dates they need, and you decide who borrows it."
          action={{ label: "List a tool", onClick: () => openForm("new"), icon: Plus }}
        />
      ) : (
        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {listings.map((tool, i) => (
              <motion.li
                layout
                key={tool._id}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.32, delay: Math.min(i, 9) * 0.04 }}
                className="tool-card group flex flex-col overflow-hidden"
              >
                <div className="relative">
                  <ToolCover media={tool.mediaUrls} category={tool.category} name={tool.name} priority={i < 2} />
                  <span className="label category-tag absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 !bg-elev/90 backdrop-blur-sm">
                    <CategoryIcon category={tool.category} className="h-3.5 w-3.5" />
                    {tool.category}
                  </span>
                  <div className="absolute right-2.5 top-2.5">
                    <LikeButton floating toolId={tool._id} toolName={tool.name} liked={tool.likedByMe} count={tool.likeCount} />
                  </div>
                </div>
                <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-xl leading-[1.2]">{tool.name}</p>
                    <RatingBadge avg={tool.avgRating} count={tool.reviewCount} className="mt-1 shrink-0" />
                  </div>
                  <div className="mt-3">
                    <Badge tone={statusTone(tool.availability)}>{tool.availability}</Badge>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink-2">{tool.description}</p>
                  <p className="mono mt-3 text-[0.7rem] text-ink-3">
                    <span className="uppercase tracking-[0.12em] text-ink-3">Cond. </span>
                    {tool.condition}
                  </p>
                  <div className="mt-2">
                    <UserPreviewCard source={{ kind: "tool", id: tool._id }} name={tool.ownerName} className="!gap-1.5 text-xs text-ink-2">
                      <UserAvatar name={tool.ownerName} className="h-5 w-5 text-[0.55rem]" />
                      <span>{tool.ownerName}</span>
                      <VerifiedBadge trusted={tool.ownerTrusted} kycStatus={tool.ownerKycStatus} size={14} compactKyc />
                    </UserPreviewCard>
                  </div>
                  <div className="mt-auto flex gap-2 pt-4">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        openForm({
                          _id: tool._id,
                          name: tool.name,
                          category: tool.category as Category,
                          condition: tool.condition as Condition,
                          description: tool.description,
                          media: tool.media,
                          mediaUrls: tool.mediaUrls,
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() =>
                        ask(
                          `remove-${tool._id}`,
                          () => remove({ toolId: tool._id }),
                          {
                            loading: "Removing listing",
                            success: "Listing removed",
                            error: "Could not remove listing",
                            description: tool.name,
                          },
                          {
                            title: "Remove this listing?",
                            description: `“${tool.name}” will be taken off the shelf, and any pending requests for it will be cancelled.`,
                            confirmLabel: "Remove listing",
                            cancelLabel: "Keep listing",
                            danger: true,
                          },
                        )
                      }
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

export function MyRequests() {
  const requests = useQuery(api.requests.myRequests, {});
  const cancel = useMutation(api.requests.cancel);
  const { error, pending, ask, dialog } = useActions();
  const [reviewing, setReviewing] = useState<{ id: Id<"requests">; name: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  return (
    <section className="space-y-5">
      <SectionTitle className="hidden md:!flex" meta={requests ? `${requests.length} sent` : undefined}>My requests</SectionTitle>
      <ActionError error={error} />
      {requests === undefined ? (
        <LedgerSkeleton label="Loading your requests…" />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Hand}
          title="You have not asked to borrow anything yet"
          description="Find a tool in the catalog, pick your dates on the calendar, and send the owner a request."
          action={{ label: "Browse catalog", href: "/board?tab=tools" }}
        />
      ) : (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r._id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-2xl leading-[1.15]">{r.toolName}</p>
                  <p className="mono mt-1 text-[0.72rem] text-ink-3">
                    {formatDate(r.startDate)} → {formatDate(r.endDate)} · from <UserPreviewCard source={{ kind: "request", id: r._id, person: "lender" }} name={r.lenderName} className="!gap-1">
                      <span>{r.lenderName}</span>
                      <VerifiedBadge trusted={r.lenderTrusted} kycStatus={r.lenderKycStatus} size={14} compactKyc />
                    </UserPreviewCard>
                    {r.loanStatus === "returned" ? " · returned" : ""}
                  </p>
                  <div className="mt-2"><PickupWindowPill value={r.pickupWindow} /></div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  {r.loanStatus === "returned" &&
                    (r.reviewed ? (
                      <span className="mono inline-flex items-center gap-1 text-[0.68rem] text-ink-3">
                        <Stars value={r.reviewRating ?? 0} className="h-3.5 w-3.5" /> Reviewed
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setReviewing({ id: r._id, name: r.toolName });
                          setReviewOpen(true);
                        }}
                      >
                        <Star className="h-4 w-4" aria-hidden="true" /> Rate & Review
                      </Button>
                    ))}
                  {r.status === "pending" && (
                    <Button
                      variant="secondary"
                      disabled={pending !== null}
                      onClick={() =>
                        ask(
                          `cancel-${r._id}`,
                          () => cancel({ requestId: r._id }),
                          {
                            loading: "Cancelling request",
                            success: "Request cancelled",
                            error: "Could not cancel request",
                            description: r.toolName,
                          },
                          {
                            title: "Cancel this request?",
                            description: `Your request to borrow “${r.toolName}” from ${formatDate(r.startDate)} to ${formatDate(r.endDate)} will be withdrawn.`,
                            confirmLabel: "Cancel request",
                            cancelLabel: "Keep request",
                            danger: true,
                          },
                        )
                      }
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {dialog}
      {reviewing && (
        <ReviewDialog
          key={reviewing.id}
          open={reviewOpen}
          requestId={reviewing.id}
          toolName={reviewing.name}
          onDone={() => setReviewOpen(false)}
        />
      )}
    </section>
  );
}

export function IncomingRequests() {
  const requests = useQuery(api.requests.incomingRequests, {});
  const approve = useMutation(api.requests.approve);
  const decline = useMutation(api.requests.decline);
  const { error, pending, run, ask, dialog } = useActions();

  return (
    <section className="space-y-5">
      <SectionTitle
        className="hidden md:!flex"
        meta={requests ? `${requests.filter((r) => r.status === "pending").length} waiting on you` : undefined}
      >
        Incoming requests
      </SectionTitle>
      <ActionError error={error} />
      {requests === undefined ? (
        <LedgerSkeleton label="Loading incoming requests…" />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No one has asked to borrow your tools yet"
          description="Requests from neighbors land here. Clear photos and a short description help your listings get noticed."
          action={{ label: "See my listings", href: "/board?tab=listings" }}
        />
      ) : (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r._id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-2xl leading-[1.15]">
                    <UserPreviewCard source={{ kind: "request", id: r._id, person: "borrower" }} name={r.borrowerName} className="!gap-1">
                      <span>{r.borrowerName}</span>
                      <VerifiedBadge trusted={r.borrowerTrusted} kycStatus={r.borrowerKycStatus} size={15} compactKyc />
                    </UserPreviewCard>{" "}
                    <span className="font-normal text-ink-3">wants</span> {r.toolName}
                  </p>
                  <p className="mono mt-1 text-[0.72rem] text-ink-3">
                    {formatDate(r.startDate)} → {formatDate(r.endDate)}
                  </p>
                  <div className="mt-2"><PickupWindowPill value={r.pickupWindow} /></div>
                  {r.message && (
                    <p className="mt-2 border-l-2 border-acc/50 pl-3 text-sm leading-relaxed text-ink-2">
                      &ldquo;{r.message}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  {r.status === "pending" && (
                    <>
                      <Button
                        loading={pending === `approve-${r._id}`}
                        disabled={pending !== null}
                        onClick={() =>
                          run(`approve-${r._id}`, () => approve({ requestId: r._id }), {
                            loading: "Approving request",
                            success: "Request approved",
                            error: "Could not approve request",
                            successDescription: `${r.borrowerName} can borrow ${r.toolName}.`,
                          })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        disabled={pending !== null}
                        onClick={() =>
                          ask(
                            `decline-${r._id}`,
                            () => decline({ requestId: r._id }),
                            {
                              loading: "Declining request",
                              success: "Request declined",
                              error: "Could not decline request",
                              description: `${r.borrowerName} · ${r.toolName}`,
                            },
                            {
                              title: "Decline this request?",
                              description: `${r.borrowerName} asked to borrow “${r.toolName}” from ${formatDate(r.startDate)} to ${formatDate(r.endDate)}.`,
                              confirmLabel: "Decline request",
                              cancelLabel: "Keep request",
                              danger: true,
                            },
                          )
                        }
                      >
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
      {dialog}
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
    <ul className="mono mt-3 space-y-0.5 border-t border-rule pt-2 text-[0.7rem] text-ink-3">
      {activity.map((a, i) => (
        <li key={i} className={a.status === "failed" ? "text-bad" : ""}>
          <span className="text-ink-3">↳ </span>
          {a.summary} · {timeAgo(a.at)}
        </li>
      ))}
    </ul>
  );
}

export function MyLoans() {
  const loans = useQuery(api.loans.myLoans, {});
  const markReturned = useMutation(api.loans.markReturned);
  const { error, pending, ask, dialog } = useActions();
  const [reviewing, setReviewing] = useState<{ id: Id<"requests">; name: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const searchParams = useSearchParams();
  const router = useRouter();
  const reviewParam = searchParams.get("review");

  const [handledReview, setHandledReview] = useState<string | null>(null);
  if (reviewParam !== handledReview && (!reviewParam || loans)) {
    setHandledReview(reviewParam);
    const loan = reviewParam
      ? loans?.find(
          (l) => l.requestId === reviewParam && l.role === "borrower" && l.status === "returned" && !l.reviewed,
        )
      : undefined;
    if (loan) {
      setReviewing({ id: loan.requestId, name: loan.toolName });
      setReviewOpen(true);
    }
  }
  useEffect(() => {
    if (reviewParam && loans && handledReview === reviewParam) {
      router.replace("/board?tab=loans", { scroll: false });
    }
  }, [reviewParam, loans, router, handledReview]);

  return (
    <section className="space-y-5">
      <SectionTitle className="hidden md:!flex" meta={loans ? `${loans.filter((l) => l.status === "active").length} out now` : undefined}>
        Loans
      </SectionTitle>
      <ActionError error={error} />
      {loans === undefined ? (
        <LedgerSkeleton label="Loading loans…" />
      ) : loans.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No loans yet"
          description="Approved requests show up here, with dates, return status, and reminders."
          action={{ label: "Browse catalog", href: "/board?tab=tools" }}
        />
      ) : (
        <ul className="space-y-2">
          {loans.map((loan) => (
            <li key={`${loan._id}-${loan.role}`}>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-2xl leading-[1.15]">{loan.toolName}</p>
                    <p className="mono mt-1 text-[0.72rem] text-ink-3">
                      {loan.role === "lender" ? "Lent to " : "Borrowed from "}
                      <UserPreviewCard
                        source={{ kind: "request", id: loan.requestId, person: loan.role === "lender" ? "borrower" : "lender" }}
                        name={loan.role === "lender" ? loan.borrowerName : loan.lenderName}
                        className="!gap-1"
                      >
                        <span>{loan.role === "lender" ? loan.borrowerName : loan.lenderName}</span>
                        <VerifiedBadge
                          trusted={loan.role === "lender" ? loan.borrowerTrusted : loan.lenderTrusted}
                          kycStatus={loan.role === "lender" ? loan.borrowerKycStatus : loan.lenderKycStatus}
                          size={14}
                          compactKyc
                        />
                      </UserPreviewCard>{" "}
                      ·{" "}
                      {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge tone={statusTone(loan.status)}>{loan.status}</Badge>
                    {loan.status === "returned" &&
                      loan.role === "borrower" &&
                      (loan.reviewed ? (
                        <span className="mono inline-flex items-center gap-1 text-[0.68rem] text-ink-3">
                          <Star className="h-3.5 w-3.5 fill-current text-star" aria-hidden="true" /> Reviewed
                        </span>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setReviewing({ id: loan.requestId, name: loan.toolName });
                            setReviewOpen(true);
                          }}
                        >
                          <Star className="h-4 w-4" aria-hidden="true" /> Rate & Review
                        </Button>
                      ))}
                    {loan.status === "active" && loan.role === "lender" && (
                      <Button
                        disabled={pending !== null}
                        onClick={() =>
                          ask(
                            `return-${loan._id}`,
                            () => markReturned({ loanId: loan._id as Id<"loans"> }),
                            {
                              loading: "Marking as returned",
                              success: "Tool returned",
                              error: "Could not mark as returned",
                              successDescription: `${loan.toolName} has been marked as returned.`,
                            },
                            {
                              title: "Mark this tool as returned?",
                              description: `Confirm that ${loan.borrowerName} has brought back “${loan.toolName}”. This closes the loan.`,
                              confirmLabel: "Mark returned",
                              cancelLabel: "Not yet",
                            },
                          )
                        }
                      >
                        Mark returned
                      </Button>
                    )}
                  </div>
                </div>
                {loan.status === "active" && (
                  <LoanTimeline
                    loan={loan}
                    canRemind={loan.role === "lender"}
                    borrowerName={loan.borrowerName}
                  />
                )}
                <LoanActivity activity={loan.activity} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      {dialog}
      {reviewing && (
        <ReviewDialog
          key={reviewing.id}
          open={reviewOpen}
          requestId={reviewing.id}
          toolName={reviewing.name}
          onDone={() => setReviewOpen(false)}
        />
      )}
    </section>
  );
}
