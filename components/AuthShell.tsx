import Link from "next/link";
import type { ReactNode } from "react";
import { LoopEmblem } from "@/components/LoopEmblem";

export function AuthShell({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="ll-hero mx-auto flex max-w-md flex-col items-center py-4 md:py-8">
      <LoopEmblem className="h-16 w-16 text-ink" strokeWidth={4} />
      <p className="label mt-6 text-acc">{eyebrow}</p>
      <h1 className="font-display mt-3 text-center text-3xl leading-[1.15] tracking-[-0.03em]">{title}</h1>
      <div className="mt-8 flex w-full justify-center">{children}</div>
      <Link href="/" className="label mt-8 text-ink-3 transition-colors hover:text-acc">
        ← Back to the catalog
      </Link>
    </div>
  );
}

export function AuthUnavailable() {
  return (
    <div className="surface w-full p-5 text-sm">
      <p className="label text-acc">Setup pending</p>
      <p className="mt-2 font-display text-xl leading-[1.2]">Sign-in is not connected yet.</p>
      <p className="mt-2 leading-relaxed text-ink-2">
        Add the Clerk and Convex values from <code className="font-mono text-xs">.env.example</code> to{" "}
        <code className="font-mono text-xs">.env.local</code> and restart the app.
      </p>
    </div>
  );
}
