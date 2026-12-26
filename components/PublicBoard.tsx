"use client";

import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";

export function PublicToolList() {
  const tools = useQuery(api.tools.listPublicAvailable, {});
  if (tools === undefined) {
    return <p className="text-sm text-ink/60">Loading available tools...</p>;
  }
  if (tools.length === 0) {
    return <p className="text-sm text-ink/60">No tools are available right now. Check back soon.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool, i) => (
        <li key={`${tool.name}-${i}`} className="rounded-xl border border-ink/10 bg-white p-4">
          <p className="font-medium">{tool.name}</p>
          <p className="mt-1 text-xs uppercase tracking-wide text-moss">{tool.category}</p>
        </li>
      ))}
    </ul>
  );
}

export function PublicCta({ clerkEnabled }: { clerkEnabled: boolean }) {
  const style =
    "inline-flex rounded-full bg-moss px-6 py-3 font-medium text-white shadow-sm hover:bg-moss-dark";
  if (!clerkEnabled) {
    return (
      <Link href="/board" className={style}>
        Sign in to lend or borrow
      </Link>
    );
  }
  return (
    <>
      <SignInButton mode="modal" forceRedirectUrl="/board">
        <button className={style}>Sign in to lend or borrow</button>
      </SignInButton>
    </>
  );
}
