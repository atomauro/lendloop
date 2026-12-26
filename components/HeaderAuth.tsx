"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";

export function HeaderAuth({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button className="rounded-full bg-moss px-4 py-1.5 font-medium text-white hover:bg-moss-dark">
            Sign in
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </>
  );
}
