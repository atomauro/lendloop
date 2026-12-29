import Link from "next/link";
import { LoopEmblem } from "@/components/LoopEmblem";
import { BackButton } from "@/components/BackButton";

export default function NotFound() {
  return (
    <div className="ll-hero ll-not-found mx-auto flex max-w-xl flex-col items-center py-8 text-center md:py-16">
      <LoopEmblem className="h-28 w-28 text-ink" strokeWidth={3} />
      <p className="label mt-8 text-acc">404 · Not on the shelf</p>
      <h1 className="font-display mt-4 text-[clamp(2.2rem,5vw,3.4rem)] leading-[1.08] font-bold tracking-[-0.03em]">
        This page isn&apos;t here.
      </h1>
      <p className="mt-4 max-w-md text-[1.02rem] leading-relaxed text-ink-2">
        The link may be old, or the page moved. The catalog and the board are still where you left them.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <BackButton fallback="/" label="Go back" className="!min-h-11" />
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg border border-acc bg-acc px-5 py-3 text-sm font-bold text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2"
        >
          Back to catalog <span aria-hidden>→</span>
        </Link>
        <Link
          href="/board"
          className="inline-flex items-center rounded-lg border border-rule bg-elev px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-rule-hi"
        >
          Open the board
        </Link>
      </div>
    </div>
  );
}
