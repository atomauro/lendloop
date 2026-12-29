import Link from "next/link";
import { PublicCta, PublicToolList } from "@/components/PublicBoard";
import { SetupNotice } from "@/components/SetupNotice";
import { LoopEmblem } from "@/components/LoopEmblem";
import { backendConfigured, clerkConfigured, convexUrl } from "@/lib/config";
import { absoluteUrl, siteDescription } from "@/lib/site";

export const dynamic = "force-dynamic";

const steps = [
  { n: "01", t: "Look at the shelf", d: "See which drills, ladders, tents, and mixers neighbors have listed as free." },
  { n: "02", t: "Ask for dates", d: "Send the owner the days you need it, with a short note if you like." },
  { n: "03", t: "Bring it back", d: "The owner approves, you borrow, and the lender marks it returned when it comes home." },
];

const webApplication = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "LendLoop",
  description: siteDescription,
  url: absoluteUrl("/"),
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser",
  isAccessibleForFree: true,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

const structuredData = JSON.stringify(webApplication).replace(/</g, "\\u003c");

export default function HomePage() {
  return (
    <div className="space-y-16 md:space-y-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <section className="ll-hero grid gap-10 md:grid-cols-[minmax(0,1fr)_220px] lg:grid-cols-[minmax(0,1fr)_260px] md:gap-8">
        <div className="min-w-0">
          <p data-reveal className="label text-acc">
            Vol. 01 · The lending board
          </p>
          <h1
            data-reveal
            className="font-display mt-5 text-[clamp(2.5rem,5.2vw,4.5rem)] text-balance leading-[1.08] font-bold tracking-[-0.03em]"
          >
            Borrow what you need.
            <br />
            <span className="hero-accent">Lend what you don&apos;t.</span>
          </h1>
          <div data-reveal className="mt-8 flex flex-col gap-6 border-t border-rule pt-6">
            <p className="max-w-xl text-[1.02rem] leading-relaxed text-ink-2">
              A board for the block. Neighbors list the tools sitting in their garage, and anyone nearby can ask to
              borrow one for a few days. No buying a ladder for one afternoon.
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <PublicCta clerkEnabled={clerkConfigured} />
              <Link href="/board" className="inline-flex items-center rounded-lg border border-rule bg-elev px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-rule-hi">
                Open the board
              </Link>
            </div>
          </div>
        </div>
        <aside data-reveal className="hidden md:flex md:flex-col md:items-end md:justify-between">
          <LoopEmblem className="h-56 w-56 text-ink" strokeWidth={2.4} />
          <dl className="surface mt-6 w-full px-4 py-3">
            <div className="flex justify-between py-1">
              <dt className="label text-ink-3">Categories</dt>
              <dd className="mono text-xs">07</dd>
            </div>
            <div className="flex justify-between py-1">
              <dt className="label text-ink-3">Max loan</dt>
              <dd className="mono text-xs">60 days</dd>
            </div>
            <div className="flex justify-between py-1">
              <dt className="label text-ink-3">Approvals</dt>
              <dd className="mono text-xs">By owner</dd>
            </div>
          </dl>
        </aside>
      </section>

      <section data-reveal className="grid gap-4 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.n} className="tool-card p-6">
            <p className="mono text-xs text-acc">{s.n}</p>
            <h3 className="font-display mt-2 text-2xl">{s.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">{s.d}</p>
          </div>
        ))}
      </section>

      <section data-reveal className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-3">
          <h2 className="font-display text-4xl leading-[1.15]">On the shelf today</h2>
          <p className="label text-ink-3">Owner details are only visible to signed-in neighbors</p>
        </div>
        {backendConfigured && convexUrl ? <PublicToolList /> : <SetupNotice />}
      </section>
    </div>
  );
}
