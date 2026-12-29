"use client";

import { useAction, useQuery } from "convex/react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Clock, Fingerprint, FlaskConical, ScanFace, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/constants";
import { KycStatusPill } from "./VerifiedBadge";

/** "Verify identity" card for the signed-in neighbor. */
export function KycCard({ variant = "board" }: { variant?: "board" | "admin" }) {
  const kyc = useQuery(api.kyc.getMyKycStatus, {});
  const start = useAction(api.kyc.startVerification);
  const simulate = useAction(api.kyc.simulateSandboxApproval);
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState<"start" | "sim" | null>(null);
  const [notice, setNotice] = useState<{ message: string; demo: boolean } | null>(null);

  if (kyc === undefined || kyc === null) return null;
  const status = kyc.status;

  async function onStart() {
    setBusy("start");
    setNotice(null);
    try {
      const res = await start({});
      if (res.ok) {
        sileo.info({ title: "Opening Didit", description: "Finish the ID and selfie check in the new tab." });
        window.open(res.url, "_blank", "noopener,noreferrer");
      } else {
        setNotice({ message: res.message, demo: res.demoSimulation && variant === "admin" });
      }
    } catch (err) {
      setNotice({ message: errorMessage(err), demo: false });
    } finally {
      setBusy(null);
    }
  }

  async function onSimulate() {
    setBusy("sim");
    try {
      await simulate({});
      setNotice(null);
      sileo.success({ title: "Identity verified", description: "Your KYC Verified badge now shows across LendLoop." });
    } catch (err) {
      sileo.error({ title: "Could not complete the sandbox check", description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const approved = status === "approved";
  const waiting = status === "pending" || status === "in_review";

  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className={`kyc-card ${approved ? "is-approved" : ""}`}
      aria-label="Identity verification"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className={`kyc-card-icon ${approved ? "is-approved" : ""}`}>
          {approved ? <ShieldCheck className="h-5 w-5" aria-hidden="true" /> : status === "declined" ? <ShieldAlert className="h-5 w-5" aria-hidden="true" /> : <ScanFace className="h-5 w-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
            {variant === "admin" ? "Your Didit KYC" : "Verify identity"}
            <KycStatusPill status={status} />
          </p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">
            {approved
              ? `Your identity is verified${kyc.documentType ? ` (${kyc.documentType})` : ""}. Neighbors see the KYC Verified badge next to your name.`
              : waiting
                ? status === "in_review"
                  ? "Didit is reviewing your verification. This usually takes a few minutes."
                  : "Your verification is in progress. Continue where you left off if you closed the Didit window."
                : status === "declined"
                  ? "The last verification was declined. You can try again with a clear photo of your ID."
                  : "A quick ID + selfie check with Didit. Verified neighbors earn more trust when lending and borrowing."}
          </p>
          {kyc.latestSession && (
            <p className="mono mt-1.5 flex items-center gap-1.5 text-[0.66rem] text-ink-3">
              <Clock className="h-3 w-3" aria-hidden="true" /> Last session: {kyc.latestSession.status}
            </p>
          )}
          {notice && (
            <p role="status" className="mt-2 rounded-lg border border-rule bg-panel px-3 py-2 text-xs leading-relaxed text-ink-2">
              {notice.message}
              {notice.demo && " You can use Complete sandbox check instead."}
            </p>
          )}
        </div>
      </div>
      {!approved && !kyc.banned && (
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            onClick={onStart}
            disabled={busy !== null}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-acc bg-acc px-3.5 py-2 text-sm font-bold text-acc-ink transition-colors hover:border-acc-2 hover:bg-acc-2 disabled:opacity-60"
          >
            <Fingerprint className="h-4 w-4" aria-hidden="true" />
            {busy === "start" ? "Starting…" : waiting && kyc.latestSession?.verificationUrl ? "Restart verification" : "Verify identity"}
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </motion.button>
          {waiting && kyc.latestSession?.verificationUrl && (
            <a
              href={kyc.latestSession.verificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-rule bg-elev px-3.5 py-2 text-sm font-semibold text-ink hover:border-rule-hi"
            >
              Continue <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {variant === "admin" && kyc.demoSimulation && (
            <motion.button
              type="button"
              onClick={onSimulate}
              disabled={busy !== null}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              title="Marks your identity as approved without uploading a document"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-rule-hi bg-panel px-3.5 py-2 text-sm font-semibold text-ink-2 transition-colors hover:border-acc hover:text-acc disabled:opacity-60"
            >
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              {busy === "sim" ? "Completing…" : "Complete sandbox check"}
            </motion.button>
          )}
        </div>
      )}
    </motion.section>
  );
}
