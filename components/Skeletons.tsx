import { LoopLoader } from "./LoopLoader";

export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`ll-skeleton block ${className}`} aria-hidden="true" />;
}

export function ToolCardsSkeleton({
  label = "Checking the shelves…",
  variant = "board",
  count = 3,
}: {
  label?: string;
  variant?: "public" | "board" | "mine";
  count?: number;
}) {
  const cards = (
    <ul
      aria-hidden="true"
      className={`grid gap-5 ${variant === "public" ? "sm:grid-cols-2" : "md:grid-cols-2"} lg:grid-cols-3`}
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="tool-card ll-skeleton-card flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-[22px] w-24" />
          </div>
          {variant === "public" ? (
            <div className="flex items-end justify-between gap-3 px-4 pb-4 pt-5">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="mt-3 h-[21px] w-24" />
              </div>
              <Skeleton className="h-16 w-16 shrink-0" />
            </div>
          ) : (
            <div className="flex flex-1 flex-col px-4 pb-4 pt-5">
              <div className="flex items-start justify-between gap-3">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="-mt-1 h-12 w-12 shrink-0" />
              </div>
              <Skeleton className="mt-3 h-[21px] w-20" />
              <div className="mt-3 space-y-2 py-1">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
              {variant === "mine" ? (
                <Skeleton className="mt-3 h-4 w-24" />
              ) : (
                <div className="mt-4 space-y-2 border-t border-rule pt-3">
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              )}
              <div className="mt-auto flex gap-2 pt-4">
                <Skeleton className="h-[38px] w-36" />
                {variant === "mine" && <Skeleton className="h-[38px] w-20" />}
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div aria-busy="true" className={variant === "public" ? "space-y-8" : "space-y-4"}>
      {variant === "public" && (
        <div className="ll-marquee -mx-5 px-0" aria-hidden="true">
          <div className="flex w-full items-center gap-6 px-6 py-2.5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      )}
      <LoopLoader label={label} size="sm" horizontal className="!justify-start" />
      {cards}
    </div>
  );
}

export function LedgerSkeleton({ label = "Loading records…", count = 3 }: { label?: string; count?: number }) {
  return (
    <div aria-busy="true" className="space-y-3">
      <LoopLoader label={label} size="sm" horizontal className="!justify-start" />
      <ul aria-hidden="true" className="space-y-2">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>
            <div className="ledger-row ll-skeleton-card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-[27.6px] w-2/5 min-w-28" />
                <Skeleton className="mt-1 h-[17px] w-3/5 min-w-36" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-[21px] w-20" />
                <Skeleton className="h-[38px] w-28" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BoardSkeleton({ label = "Checking your account…" }: { label?: string }) {
  return (
    <div className="space-y-8" aria-busy="true">
      <div className="ll-hero grid gap-4 border-b border-rule pb-6 md:grid-cols-[1fr_auto] md:items-end">
        <div aria-hidden="true">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="mt-2 h-[clamp(2.6rem,6vw,4.5rem)] w-64 max-w-full" />
        </div>
        <LoopLoader label={label} size="sm" horizontal className="md:!justify-end" />
      </div>
      <div className="flex flex-wrap gap-2 border-b border-rule pb-3" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-6 w-24" />
        ))}
      </div>
      <div aria-hidden="true" className="space-y-6">
        <div className="border-b border-rule pb-2">
          <Skeleton className="h-[35px] w-40" />
        </div>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-8 w-24" />
          ))}
        </div>
      </div>
      <div aria-hidden="true">
        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="tool-card ll-skeleton-card">
              <div className="flex items-center justify-between px-4 py-2.5">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-[22px] w-24" />
              </div>
              <div className="px-4 pb-4 pt-5">
                <div className="flex items-start justify-between gap-3">
                  <Skeleton className="h-6 w-2/3" />
                  <Skeleton className="-mt-1 h-12 w-12" />
                </div>
                <Skeleton className="mt-3 h-[21px] w-20" />
                <Skeleton className="mt-3 h-10 w-full" />
                <div className="mt-4 space-y-2 border-t border-rule pt-3">
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <Skeleton className="mt-4 h-[38px] w-36" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function AuthSkeleton() {
  return (
    <div className="surface w-full max-w-[400px] space-y-5 p-6" aria-busy="true">
      <LoopLoader label="Connecting to sign-in…" size="sm" horizontal />
      <div aria-hidden="true" className="space-y-4">
        <Skeleton className="mx-auto h-6 w-40" />
        <Skeleton className="mx-auto h-4 w-56 max-w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    </div>
  );
}
