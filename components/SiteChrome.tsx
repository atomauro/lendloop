"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import type { ReactNode } from "react";
import { LoopEmblem } from "./LoopEmblem";
import { ThemeToggle } from "./ThemeToggle";

/** Global header, hidden on the standalone /admin console which brings its own header. */
export function SiteHeader({ adminButton, auth, notifications }: { adminButton: ReactNode; auth: ReactNode; notifications?: ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;
  return (
    <header data-reveal className="ll-header">
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-stretch px-5 md:grid-cols-[auto_1fr_auto]">
        <Link
          href="/"
          className="flex items-center gap-3 py-4 pr-3 md:pr-6 md:border-r md:border-rule"
          aria-label="LendLoop home"
        >
          <LoopEmblem className="h-9 w-9 text-ink" strokeWidth={7} />
          <span className="font-display text-xl leading-[1.15] tracking-[-0.03em]">LendLoop</span>
        </Link>
        <div className="hidden items-center justify-between px-6 md:flex">
          <p className="label text-ink-3">Neighborhood tool library</p>
          <p className="label text-ink-3">Shelf index · Loans · Returns</p>
        </div>
        <nav className="flex items-center gap-2 text-sm sm:gap-5 md:border-l md:border-rule md:pl-6">
          <Link href="/board" className="label inline-flex items-center gap-1.5 text-ink-2 transition-colors hover:text-acc">
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="max-[420px]:sr-only">Board</span>
          </Link>
          {adminButton}
          {notifications}
          <ThemeToggle />
          {auth}
        </nav>
      </div>
    </header>
  );
}
