"use client";

import { SignInButton, useAuth } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { AdminPanel } from "./AdminPanel";
import { AllTools } from "./AllTools";
import { IncomingRequests, MyListings, MyLoans, MyRequests } from "./MyViews";

type Tab = "tools" | "listings" | "requests" | "incoming" | "loans" | "admin";

export function Board() {
  const { isLoaded, isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const storeUser = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [tab, setTab] = useState<Tab>("tools");
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    storeUser({}).catch(() => setSyncError("Could not load your profile. Refresh to try again."));
  }, [isAuthenticated, storeUser]);

  if (!isLoaded) return <p className="text-sm text-ink/60">Loading...</p>;

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-ink/10 bg-white p-8 text-center">
        <h1 className="text-2xl font-semibold">Sign in to lend or borrow</h1>
        <p className="mt-2 text-sm text-ink/70">
          The board, your listings, and requests are only available to signed-in neighbors.
        </p>
        <SignInButton mode="modal">
          <button className="mt-6 rounded-full bg-moss px-6 py-2.5 font-medium text-white hover:bg-moss-dark">
            Sign in
          </button>
        </SignInButton>
      </div>
    );
  }

  if (syncError) return <p className="text-sm text-clay">{syncError}</p>;
  if (!me) return <p className="text-sm text-ink/60">Setting up your profile...</p>;

  const tabs: { id: Tab; label: string }[] = [
    { id: "tools", label: "All tools" },
    { id: "listings", label: "My listings" },
    { id: "requests", label: "My requests" },
    { id: "incoming", label: "Incoming requests" },
    { id: "loans", label: "Loans" },
    ...(me.role === "admin" ? [{ id: "admin" as Tab, label: "Admin" }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">Hi {me.name}</h1>
        <p className="text-sm text-ink/60">
          {me.role === "admin" ? "Admin" : "Neighbor"}
          {me.trustedLender ? " · Trusted lender" : ""}
        </p>
      </div>
      <div role="tablist" className="flex flex-wrap gap-2 border-b border-ink/10 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm ${
              tab === t.id ? "bg-ink text-white" : "bg-white text-ink/70 hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "tools" && <AllTools />}
      {tab === "listings" && <MyListings />}
      {tab === "requests" && <MyRequests />}
      {tab === "incoming" && <IncomingRequests />}
      {tab === "loans" && <MyLoans />}
      {tab === "admin" && me.role === "admin" && <AdminPanel />}
    </div>
  );
}
