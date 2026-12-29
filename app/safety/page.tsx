import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Borrowing Safety & Liability Waiver",
  description: "Safety checklist for borrowing and lending tools on LendLoop, plus the peer-to-peer release of liability.",
  alternates: { canonical: "/safety" },
};

export default function SafetyPage() {
  return (
    <LegalPage
      eyebrow="Safety"
      title="Borrowing Safety & Liability Waiver"
      updated="December 28, 2026"
      current="/safety"
      intro="Sharing tools works best when everyone checks the equipment and uses it carefully. Follow this guide every time you borrow or lend."
      sections={[
        {
          id: "inspection",
          title: "Pre-use inspection checklist",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Inspect the tool with the owner at pickup. Note existing damage in the request or a comment.</li>
              <li>Check cords, plugs, batteries, and chargers for cuts, cracks, or swelling.</li>
              <li>Make sure guards, handles, locks, and safety switches are present and working.</li>
              <li>Confirm blades, bits, and discs are sharp, undamaged, and rated for the tool and material.</li>
              <li>For ladders, check hinges, locks, rungs, and feet before climbing.</li>
              <li>Do not use a tool that looks damaged or behaves unusually. Tell the owner instead.</li>
            </ul>
          ),
        },
        {
          id: "ppe",
          title: "Protective equipment",
          body: (
            <p>
              Wear the right protection for the job: safety glasses or a face shield, hearing protection, gloves suited
              to the task, sturdy closed shoes, and a dust mask when sanding or cutting. Tie back loose clothing and
              hair, and keep children and pets away from the work area.
            </p>
          ),
        },
        {
          id: "power",
          title: "Power tool safety",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Read the manufacturer&apos;s instructions before first use and ask the owner about anything unclear.</li>
              <li>Disconnect power or remove the battery before changing blades, bits, or discs.</li>
              <li>Use outdoor-rated extension cords and ground-fault protection when working outside or near water.</li>
              <li>Keep both hands on the tool, secure your workpiece, and never disable guards or safety switches.</li>
              <li>For pressure washers, never point the jet at people, animals, or electrical equipment.</li>
              <li>Let tools cool down and clean off dust and debris before returning them.</li>
            </ul>
          ),
        },
        {
          id: "return",
          title: "Care and return",
          body: (
            <p>
              Return tools on the agreed date, clean and with all accessories. Report any damage, malfunction, or lost
              part to the owner promptly so it can be fixed before the next neighbor borrows it.
            </p>
          ),
        },
        {
          id: "waiver",
          title: "Peer-to-peer release of liability",
          body: (
            <>
              <p>
                By borrowing or lending through LendLoop, you acknowledge that tool use carries inherent risks, that
                LendLoop is a neutral platform and not a party to your arrangement, and that you voluntarily assume
                those risks. To the fullest extent permitted by law, you release LendLoop and its operators from claims
                arising from the condition, use, or misuse of tools, or from interactions with other users.
              </p>
              <p>
                This guide does not replace professional training or the manufacturer&apos;s instructions. See the{" "}
                <Link href="/terms" className="font-semibold text-ink underline underline-offset-2 hover:text-acc">Terms of Service</Link>{" "}
                for the full limitation of liability.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
