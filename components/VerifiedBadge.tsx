"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck } from "lucide-react";

export type KycStatus = "unverified" | "pending" | "approved" | "declined" | "in_review";

const SEAL =
  "M12 1.6l2.35 1.72 2.9-.36 1.2 2.67 2.67 1.2-.36 2.9L22.4 12l-1.72 2.35.36 2.9-2.67 1.2-1.2 2.67-2.9-.36L12 22.4l-2.35-1.72-2.9.36-1.2-2.67-2.67-1.2.36-2.9L1.6 12l1.72-2.35-.36-2.9 2.67-1.2 1.2-2.67 2.9.36z";

/** Instagram-style filled seal with a crisp white check. */
export function TrustedSeal({ size = 16, className = "" }: { size?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className={`verified-seal ${className}`}
      title="Trusted Lender"
      initial={reduce ? false : { scale: 0.4, rotate: -20 }}
      animate={{ scale: 1, rotate: 0 }}
      whileHover={reduce ? undefined : { scale: 1.15 }}
      transition={{ type: "spring", stiffness: 520, damping: 18 }}
      role="img"
      aria-label="Trusted Lender"
    >
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path d={SEAL} fill="var(--verified)" />
        <path d="M7.6 12.3l2.9 2.9 5.9-6.1" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="verified-tip" aria-hidden="true">
        Trusted Lender
      </span>
    </motion.span>
  );
}

export function KycPill({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="kyc-pill"
      title="Identity verified with Didit KYC"
      initial={reduce ? false : { scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 480, damping: 22 }}
    >
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      {compact ? <span className="sr-only">KYC Verified</span> : <span>KYC Verified</span>}
    </motion.span>
  );
}

/** Trust marks for a neighbor: Trusted Lender seal and/or KYC Verified pill. Renders nothing when neither applies. */
export function VerifiedBadge({
  trusted,
  kycStatus,
  size = 16,
  compactKyc = false,
  className = "",
}: {
  trusted?: boolean | null;
  kycStatus?: string | null;
  size?: number;
  compactKyc?: boolean;
  className?: string;
}) {
  const kyc = kycStatus === "approved";
  if (!trusted && !kyc) return null;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 align-middle ${className}`}>
      {trusted && <TrustedSeal size={size} />}
      {kyc && <KycPill compact={compactKyc} />}
    </span>
  );
}

export const KYC_LABELS: Record<string, string> = {
  unverified: "Unverified",
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  in_review: "In review",
};

export function KycStatusPill({ status }: { status: string }) {
  const tone =
    status === "approved" ? "kyc-approved" : status === "declined" ? "kyc-declined" : status === "in_review" || status === "pending" ? "kyc-pending" : "";
  return (
    <span className={`kyc-status ${tone}`}>
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      {KYC_LABELS[status] ?? status}
    </span>
  );
}
