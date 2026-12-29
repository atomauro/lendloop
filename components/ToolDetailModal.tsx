"use client";

import { useMutation, useQuery } from "convex/react";
import {
  CalendarDays,
  Hand,
  MessageCircle,
  Send,
  Star as StarIcon,
  ShieldCheck,
  Trash,
} from "lucide-react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage, timeAgo } from "@/lib/constants";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { CategoryIcon } from "./CategoryIcon";
import { Dialog } from "./Dialog";
import { notifyWarning } from "./feedback";
import { LoopLoader } from "./LoopLoader";
import { LikeButton, RatingBadge, Stars } from "./SocialBits";
import { MediaViewer } from "./MediaViewer";
import { ToolCover } from "./ToolCover";
import { EmptyState } from "./EmptyState";
import { VerifiedBadge } from "./VerifiedBadge";
import { UserAvatar, UserPreviewCard } from "./UserPreviewCard";
import { Badge, Button, statusTone } from "./ui";

export function ToolDetailModal({
  toolId,
  open,
  onClose,
  onBorrow,
}: {
  toolId: Id<"tools">;
  open: boolean;
  onClose: () => void;
  onBorrow: (tool: { id: Id<"tools">; name: string }) => void;
}) {
  const tool = useQuery(api.tools.getDetail, open ? { toolId } : "skip");
  const social = useQuery(api.social.getToolSocial, open ? { toolId } : "skip");
  const booked = useQuery(api.requests.getBookedRanges, open ? { toolId } : "skip");
  const me = useQuery(api.users.me, {});
  const addComment = useMutation(api.social.addComment);
  const deleteComment = useMutation(api.social.deleteComment);
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);

  const media = tool?.mediaUrls ?? [];

  async function post(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (text.length < 2) {
      notifyWarning("Comment too short", "Write at least 2 characters.");
      return;
    }
    setPosting(true);
    try {
      await addComment({ toolId, body: text });
      setBody("");
    } catch (err) {
      notifyWarning("Could not post comment", errorMessage(err));
    } finally {
      setPosting(false);
    }
  }

  return (
    <Dialog
      mobileBack
      open={open}
      onClose={onClose}
      size="lg"
      title={tool?.name ?? "Tool details"}
      description={
        tool ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="label category-tag inline-flex items-center gap-1.5">
              <CategoryIcon category={tool.category} className="h-3.5 w-3.5" />
              {tool.category}
            </span>
            <Badge tone={statusTone(tool.availability)}>{tool.availability}</Badge>
            <RatingBadge avg={tool.avgRating} count={tool.reviewCount} />
          </span>
        ) : undefined
      }
    >
      {tool === undefined ? (
        <LoopLoader label="Opening the listing…" size="sm" horizontal />
      ) : tool === null ? (
        <p className="text-sm text-ink-2">This listing is no longer available.</p>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-5 md:grid-cols-[1.25fr_1fr]">
            <MediaViewer
              items={media}
              title={tool.name}
              empty={<ToolCover media={[]} category={tool.category} name={tool.name} className="!aspect-auto h-full" />}
            />

            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <UserPreviewCard source={{ kind: "tool", id: tool._id }} name={tool.ownerName} className="!gap-3">
                  <UserAvatar name={tool.ownerName} className="h-10 w-10 text-sm" />
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      {tool.isMine ? "Listed by you" : tool.ownerName}
                      <VerifiedBadge trusted={tool.ownerTrusted} kycStatus={tool.ownerKycStatus} size={16} />
                    </p>
                    <p className="mono flex items-center gap-1 text-[0.68rem] text-ink-3">
                      {tool.ownerTrusted ? "Trusted lender" : "Neighbor"}
                    </p>
                  </div>
                </UserPreviewCard>
                <LikeButton toolId={tool._id} toolName={tool.name} liked={tool.likedByMe} count={tool.likeCount} />
              </div>
              <p className="text-sm leading-relaxed text-ink-2">{tool.description}</p>
              <dl className="mono grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-rule pt-3 text-[0.72rem] text-ink-2">
                <dt className="uppercase tracking-[0.12em] text-ink-3">Condition</dt>
                <dd>{tool.condition}</dd>
                <dt className="uppercase tracking-[0.12em] text-ink-3">Saved by</dt>
                <dd>
                  {tool.likeCount} neighbor{tool.likeCount === 1 ? "" : "s"}
                </dd>
              </dl>
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                {!tool.isMine ? (
                  <Button
                    onClick={() => {
                      onClose();
                      onBorrow({ id: tool._id, name: tool.name });
                    }}
                  >
                    <Hand className="h-4 w-4" aria-hidden="true" /> Request to borrow
                  </Button>
                ) : (
                  <p className="mono flex items-center gap-1.5 text-[0.7rem] text-ink-3">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> You decide who borrows this tool.
                  </p>
                )}
              </div>
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="label flex items-center gap-2 text-ink-3">
              <CalendarDays className="h-4 w-4 text-acc" aria-hidden="true" /> Availability
            </h3>
            <AvailabilityCalendar booked={booked ?? []} value={null} readOnly loading={booked === undefined} />
          </section>

          <section className="space-y-3">
            <h3 className="label flex items-center gap-2 text-ink-3">
              <MessageCircle className="h-4 w-4 text-acc" aria-hidden="true" /> Questions & comments
              {social && <span className="text-ink-4">· {social.comments.length}</span>}
            </h3>
            {social === undefined ? (
              <LoopLoader label="Loading comments…" size="sm" horizontal />
            ) : social.comments.length === 0 ? (
              <EmptyState
                compact
                icon={MessageCircle}
                title="No questions yet"
                description="Ask the owner anything, like “Does it include bits?”"
              />
            ) : (
              <ul className="space-y-2">
                {social.comments.map((c) => (
                  <li key={c._id} className="flex items-start gap-3 rounded-lg border border-rule bg-panel px-3 py-2.5">
                    <UserPreviewCard source={{ kind: "comment", id: c._id }} name={c.authorName} className="mt-0.5 shrink-0 !rounded-full">
                      <UserAvatar name={c.authorName} className="h-7 w-7 bg-elev text-[0.65rem]" />
                    </UserPreviewCard>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        <UserPreviewCard source={{ kind: "comment", id: c._id }} name={c.authorName} className="font-semibold text-ink"><span>{c.authorName}</span></UserPreviewCard>
                        <VerifiedBadge trusted={c.authorTrusted} kycStatus={c.authorKycStatus} size={14} compactKyc />
                        {c.isOwner && <span className="mono text-[0.62rem] uppercase tracking-[0.1em] text-acc">Owner</span>}
                        <span className="mono text-[0.66rem] text-ink-3">{timeAgo(c.createdAt)}</span>
                      </p>
                      <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-ink-2">{c.body}</p>
                    </div>
                    {c.canDelete && (
                      <button
                        type="button"
                        aria-label="Delete comment"
                        className="thumb-action"
                        onClick={() =>
                          deleteComment({ commentId: c._id }).catch((err) =>
                            notifyWarning("Could not delete comment", errorMessage(err)),
                          )
                        }
                      >
                        <Trash className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={post} className="flex items-end gap-2">
              <label className="sr-only" htmlFor="tool-comment">
                Write a question or comment
              </label>
              <textarea
                id="tool-comment"
                rows={2}
                maxLength={500}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Ask a question or leave a note…"
                className="field flex-1"
              />
              <Button type="submit" loading={posting} disabled={!me}>
                <Send className="h-4 w-4" aria-hidden="true" /> Post
              </Button>
            </form>
          </section>

          <section className="space-y-3">
            <h3 className="label flex items-center gap-2 text-ink-3">
              <StarIcon className="h-4 w-4 text-acc" aria-hidden="true" /> Verified borrower reviews
              {social && social.reviewCount > 0 && (
                <RatingBadge avg={social.avgRating} count={social.reviewCount} />
              )}
            </h3>
            {social === undefined ? null : social.reviews.length === 0 ? (
              <EmptyState
                compact
                icon={StarIcon}
                title="No reviews yet"
                description="Borrowers can rate this tool after they return it."
              />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {social.reviews.map((r) => (
                  <li key={r._id} className="rounded-lg border border-rule bg-panel px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <UserPreviewCard source={{ kind: "review", id: r._id }} name={r.reviewerName} className="!min-w-0 !gap-1.5 text-sm font-semibold text-ink">
                        <UserAvatar name={r.reviewerName} className="h-6 w-6 bg-elev text-[0.6rem]" />
                        <span className="truncate">{r.reviewerName}</span>
                        <VerifiedBadge trusted={r.reviewerTrusted} kycStatus={r.reviewerKycStatus} size={14} compactKyc />
                      </UserPreviewCard>
                      <Stars value={r.rating} className="h-3.5 w-3.5" />
                    </div>
                    {r.comment && <p className="mt-1 text-sm leading-relaxed text-ink-2">{r.comment}</p>}
                    <p className="mono mt-1 text-[0.64rem] text-ink-3">Verified loan · {timeAgo(r.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}
