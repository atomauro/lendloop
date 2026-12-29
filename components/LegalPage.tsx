import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import type { ReactNode } from "react";

export type LegalSection = { id: string; title: string; body: ReactNode };

const PAGES = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/safety", label: "Safety & Liability" },
];

/** Shared layout for legal and policy pages. */
export function LegalPage({
  eyebrow,
  title,
  intro,
  updated,
  current,
  sections,
}: {
  eyebrow: string;
  title: string;
  intro: ReactNode;
  updated: string;
  current: string;
  sections: LegalSection[];
}) {
  return (
    <article className="mx-auto max-w-3xl">
      <div className="mb-5 flex md:mb-6">
        <BackButton fallback="/" />
      </div>
      <header className="border-b border-rule pb-6">
        <p className="label text-acc">{eyebrow}</p>
        <h1 className="font-display mt-3 text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.08] font-bold tracking-[-0.03em]">{title}</h1>
        <p className="mt-4 text-[1.02rem] leading-relaxed text-ink-2">{intro}</p>
        <p className="mono mt-4 text-xs text-ink-3">Last updated: {updated}</p>
      </header>

      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
        {sections.map((s, i) => (
          <a
            key={s.id}
            href={"#" + s.id}
            className="rounded-full border border-rule bg-panel px-3 py-1 text-xs font-semibold text-ink-2 transition-colors hover:border-acc hover:text-acc"
          >
            {i + 1}. {s.title}
          </a>
        ))}
      </nav>

      <div className="mt-8 space-y-8">
        {sections.map((s, i) => (
          <section key={s.id} id={s.id} className="scroll-mt-24">
            <h2 className="font-display text-xl leading-snug text-ink">
              <span className="mono mr-2 text-sm text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              {s.title}
            </h2>
            <div className="legal-body mt-3 space-y-3 text-[0.95rem] leading-relaxed text-ink-2">{s.body}</div>
          </section>
        ))}
      </div>

      <nav aria-label="Other policies" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-rule pt-6 text-sm">
        {PAGES.filter((p) => p.href !== current).map((p) => (
          <Link key={p.href} href={p.href} className="font-semibold text-ink-2 transition-colors hover:text-acc">
            {p.label}
          </Link>
        ))}
      </nav>
    </article>
  );
}
