"use client";

import { ClerkLoading, Show, UserButton } from "@clerk/nextjs";
import { Skeleton } from "./Skeletons";
import Link from "next/link";

export function HeaderAuth({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <>
      <ClerkLoading>
        <span role="status" className="inline-flex items-center">
          <Skeleton className="h-9 w-16 sm:w-[72px]" />
          <span className="sr-only">Checking your account</span>
        </span>
      </ClerkLoading>
      <Show when="signed-out">
        <Link
          href="/sign-in"
          className="inline-flex min-h-10 items-center whitespace-nowrap rounded-lg border border-acc bg-acc px-3 py-2 md:min-h-0 md:px-2.5 text-sm font-bold sm:px-3.5 text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2 active:translate-y-px"
        >
          Sign in
        </Link>
        <Link href="/sign-up" className="label hidden text-ink-2 transition-colors hover:text-acc md:inline">
          Sign up
        </Link>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </>
  );
}
