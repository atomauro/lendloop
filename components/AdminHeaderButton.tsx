"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { ShieldCheck } from "lucide-react";
import { Suspense } from "react";
import { api } from "@/convex/_generated/api";

const MotionLink = motion.create(Link);

export function AdminHeaderButton() {
  return (
    <Suspense fallback={null}>
      <AdminHeaderButtonInner />
    </Suspense>
  );
}

function AdminHeaderButtonInner() {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const pathname = usePathname();
  const reduce = useReducedMotion();
  if (!me || me.role !== "admin") return null;
  const active = pathname.startsWith("/admin");
  return (
    <MotionLink
      whileHover={reduce ? undefined : { y: -2 }}
      whileTap={reduce ? undefined : { scale: 0.96 }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 25 }}
      href="/admin"
      aria-current={active ? "page" : undefined}
      aria-label="Open admin console"
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-semibold transition-colors ${
        active ? "border-acc bg-acc text-acc-ink" : "border-rule bg-elev text-ink-2 hover:border-acc hover:text-ink"
      }`}
    >
      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">Admin</span>
      <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-acc-ink" : "bg-acc"}`} aria-hidden="true" />
    </MotionLink>
  );
}
