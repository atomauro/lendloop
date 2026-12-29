"use client";

import { useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/lib/constants";
import { CategoryIcon } from "./CategoryIcon";
import { ToolCover } from "./ToolCover";
import { ToolCardsSkeleton } from "./Skeletons";
import { EmptyState } from "./EmptyState";
import { VerifiedBadge } from "./VerifiedBadge";
import { catalogNo } from "./ui";

export function PublicToolList() {
  const tools = useQuery(api.tools.listPublicAvailable, {});
  const reduce = useReducedMotion();

  if (tools === undefined) {
    return <ToolCardsSkeleton variant="public" label="Checking the shelves…" />;
  }

  const counts = CATEGORIES.map((c) => ({ c, n: tools.filter((t) => t.category === c).length }));
  const tickerItems = [
    `${tools.length} tool${tools.length === 1 ? "" : "s"} on the shelf right now`,
    ...counts.filter((x) => x.n > 0).map((x) => `${x.c} · ${x.n}`),
    "Owners decide who borrows",
    "Ask for the dates you need",
  ];

  return (
    <div className="space-y-8">
      <div className="ll-marquee -mx-5 px-0" aria-hidden="true">
        <div className="ll-marquee-track">
          {[0, 1].map((k) => (
            <div key={k} className="flex">
              {tickerItems.map((t, i) => (
                <span key={`${k}-${i}`} className="label flex items-center gap-6 px-6 py-2.5 text-ink-2">
                  {t}
                  <span className="text-acc">✳</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {tools.length === 0 ? (
        <EmptyState
          title="Nothing on the shelf right now"
          description="Every tool is out with a neighbor at the moment. Check back soon, or sign in to list one of yours."
          action={{ label: "Sign in to lend a tool", href: "/sign-in" }}
        />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool, i) => (
            <motion.li
              key={`${tool.name}-${i}`}
              initial={reduce ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: Math.min(i, 8) * 0.05, ease: [0.2, 0.8, 0.2, 1] }}
              whileHover={reduce ? undefined : { y: -3 }}
              className="tool-card group overflow-hidden"
            >
              <div className="relative">
                <ToolCover media={tool.mediaUrls} category={tool.category} name={tool.name} priority={i < 2} />
                <span className="label category-tag absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 !bg-elev/90 backdrop-blur-sm">
                  <CategoryIcon category={tool.category} className="h-3.5 w-3.5" />
                  {tool.category}
                </span>
              </div>
              <div className="flex items-end justify-between gap-3 px-4 pb-4 pt-3.5">
                <div className="min-w-0">
                  <p className="mono text-[0.68rem] tracking-[0.14em] text-ink-3">
                    {catalogNo(`${tool.category}-${tool.name}-${i}`)}
                  </p>
                  <p className="font-display mt-1 text-xl leading-[1.2]">{tool.name}</p>
                  <p className="status-badge status-good mt-3 flex w-fit gap-1.5">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-good" aria-hidden />
                    On the shelf
                  </p>
                  {(tool.ownerTrusted || tool.ownerKycStatus === "approved") && (
                    <p className="mono mt-2 flex items-center gap-1.5 text-[0.66rem] text-ink-3">
                      Owner
                      <VerifiedBadge trusted={tool.ownerTrusted} kycStatus={tool.ownerKycStatus} size={14} compactKyc />
                    </p>
                  )}
                </div>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PublicCta({ clerkEnabled }: { clerkEnabled: boolean }) {
  const style =
    "inline-flex items-center gap-3 rounded-lg border border-acc bg-acc px-6 py-3.5 text-sm font-bold text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2 active:translate-y-px";
  return (
    <Link href={clerkEnabled ? "/sign-in" : "/board"} className={style}>
      Sign in to lend or borrow <span aria-hidden>→</span>
    </Link>
  );
}
