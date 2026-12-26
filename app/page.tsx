import Link from "next/link";
import { PublicCta, PublicToolList } from "@/components/PublicBoard";
import { SetupNotice } from "@/components/SetupNotice";
import { backendConfigured, clerkConfigured, convexUrl } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <div className="space-y-12">
      <section className="space-y-5">
        <p className="text-sm font-medium uppercase tracking-widest text-moss">LendLoop</p>
        <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="max-w-xl text-ink/70">
          A simple board for neighbors to share drills, ladders, tents, and mixers. See what is available nearby,
          then sign in to list your own tools or ask to borrow one.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <PublicCta clerkEnabled={clerkConfigured} />
          <Link href="/board" className="text-sm font-medium text-moss hover:underline">
            Open the board
          </Link>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Available tools</h2>
          <p className="text-xs text-ink/50">Owner details are only visible to signed-in neighbors.</p>
        </div>
        {backendConfigured && convexUrl ? <PublicToolList /> : <SetupNotice />}
      </section>
    </div>
  );
}
