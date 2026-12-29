"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cookie, FileText, Lock, ShieldCheck } from "lucide-react";
import { LoopEmblem } from "./LoopEmblem";
import { ReplayIntroButton } from "./Preloader";

const LEGAL_LINKS = [
  { href: "/terms", label: "Terms of Service", icon: FileText },
  { href: "/privacy", label: "Privacy Policy", icon: Lock },
  { href: "/cookies", label: "Cookie Policy", icon: Cookie },
  { href: "/safety", label: "Safety & Liability", icon: ShieldCheck },
] as const;

/** Professional site footer with legal links. Hidden on the standalone admin console. */
export function Footer() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;
  const hasBottomNav = pathname === "/board";
  return (
    <footer data-reveal className={"border-t border-rule bg-panel " + (hasBottomNav ? "pb-20 md:pb-0" : "")}>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="min-w-0">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="LendLoop home">
            <LoopEmblem className="h-8 w-8 text-ink" strokeWidth={7} />
            <span className="font-display text-lg leading-none tracking-[-0.03em]">LendLoop</span>
          </Link>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-2">
            A neighborhood tool library where owners decide who borrows their tools. LendLoop connects neighbors; it
            does not own, inspect, or insure the tools listed.
          </p>
        </div>
        <nav aria-label="Explore" className="text-sm">
          <p className="label text-ink-3">Explore</p>
          <ul className="mt-3 space-y-2">
            <li><Link href="/" className="text-ink-2 transition-colors hover:text-acc">Catalog</Link></li>
            <li><Link href="/board" className="text-ink-2 transition-colors hover:text-acc">Lending board</Link></li>
          </ul>
        </nav>
        <nav aria-label="Legal" className="text-sm">
          <p className="label text-ink-3">Legal</p>
          <ul className="mt-3 space-y-2">
            {LEGAL_LINKS.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className={"inline-flex items-center gap-1.5 transition-colors hover:text-acc " + (pathname === href ? "text-ink" : "text-ink-2")}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="label text-ink-3">© {new Date().getFullYear()} LendLoop · Owners decide who borrows their tools</p>
          <ReplayIntroButton />
        </div>
      </div>
    </footer>
  );
}
