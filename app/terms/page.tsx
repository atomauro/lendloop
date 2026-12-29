import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for LendLoop, a peer-to-peer neighborhood tool lending platform.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Service"
      updated="December 28, 2026"
      current="/terms"
      intro="These Terms govern your use of LendLoop. By creating an account, listing a tool, or requesting a loan, you agree to them. Please read them carefully, especially the sections on assumption of risk and limitation of liability."
      sections={[
        {
          id: "role",
          title: "What LendLoop is",
          body: (
            <>
              <p>
                LendLoop is an online platform that helps neighbors list tools, request loans, agree on dates, and keep
                track of returns. LendLoop is a neutral facilitator only. It is not the owner, lender, borrower,
                inspector, manufacturer, repairer, or insurer of any tool listed on the platform, and it is not a party
                to any lending arrangement between neighbors.
              </p>
              <p>
                Listings, descriptions, photos, condition notes, comments, and reviews are provided by users. LendLoop
                does not verify the condition, safety, legality, or suitability of any tool.
              </p>
            </>
          ),
        },
        {
          id: "accounts",
          title: "Accounts and eligibility",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>You must be at least 18 years old and able to enter into a binding agreement.</li>
              <li>You are responsible for keeping your sign-in credentials secure and for activity under your account.</li>
              <li>Information you provide must be accurate, and you may not impersonate another person.</li>
              <li>Identity verification, where offered, is processed by our verification provider and may be required for certain features.</li>
            </ul>
          ),
        },
        {
          id: "lending",
          title: "Lending between neighbors",
          body: (
            <>
              <p>
                Owners decide whether to approve each request. A loan is an agreement solely between the owner and the
                borrower, including any conditions they agree on, such as pickup, return, deposits, or fees arranged
                outside the platform.
              </p>
              <p>
                Owners are responsible for listing tools accurately, disclosing known defects, and providing any
                instructions, guards, or accessories needed for safe use. Borrowers are responsible for inspecting a
                tool before use, using it only for its intended purpose, following the manufacturer&apos;s instructions
                and applicable law, and returning it on time and in the condition received, ordinary wear excepted.
              </p>
            </>
          ),
        },
        {
          id: "risk",
          title: "Assumption of risk",
          body: (
            <p>
              Tools, especially power tools, ladders, cutting equipment, and pressure washers, can cause serious injury,
              property damage, or death if misused or defective. You understand and voluntarily assume all risks arising
              from listing, borrowing, transporting, operating, or returning tools, and from meeting other users,
              whether or not those risks are known or foreseeable.
            </p>
          ),
        },
        {
          id: "conduct",
          title: "Acceptable use",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Do not list stolen, illegal, recalled, or unsafe items, weapons, or hazardous materials.</li>
              <li>Do not upload unlawful, infringing, misleading, or offensive content, or media you do not have the right to share.</li>
              <li>Do not harass, threaten, or discriminate against other users.</li>
              <li>Do not attempt to disrupt, scrape, reverse engineer, or gain unauthorized access to the platform or other accounts.</li>
              <li>Do not use LendLoop for commercial rental businesses without our written permission.</li>
            </ul>
          ),
        },
        {
          id: "content",
          title: "Your content",
          body: (
            <p>
              You keep ownership of the photos, videos, comments, and reviews you post. You grant LendLoop a
              non-exclusive, worldwide, royalty-free license to host, store, display, and process that content solely to
              operate and improve the service. We may remove content that violates these Terms.
            </p>
          ),
        },
        {
          id: "enforcement",
          title: "Suspension and bans",
          body: (
            <p>
              We may suspend or permanently ban accounts, and remove listings, that violate these Terms, create safety
              risks, involve fraud or abuse, or harm other users. Suspended accounts cannot list tools, send requests,
              comment, or manage loans. If you believe a suspension was made in error, contact us to request a review.
            </p>
          ),
        },
        {
          id: "liability",
          title: "Disclaimer and limitation of liability",
          body: (
            <>
              <p>
                The service is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind,
                express or implied, including merchantability, fitness for a particular purpose, and non-infringement.
                To the fullest extent permitted by law, LendLoop and its operators are not liable for any injury, loss,
                damage, theft, defect, or dispute arising from tools listed on the platform or from interactions between
                users.
              </p>
              <p>
                To the fullest extent permitted by law, LendLoop&apos;s total liability for any claim relating to the
                service will not exceed one hundred US dollars (USD 100), and LendLoop will not be liable for indirect,
                incidental, special, consequential, or punitive damages, or for lost profits or data.
              </p>
            </>
          ),
        },
        {
          id: "indemnity",
          title: "Indemnification",
          body: (
            <p>
              You agree to indemnify and hold harmless LendLoop and its operators from any claims, damages, losses, and
              reasonable expenses, including legal fees, arising from your listings, your use or misuse of a tool, your
              content, your interactions with other users, or your violation of these Terms or applicable law.
            </p>
          ),
        },
        {
          id: "disputes",
          title: "Disputes between users",
          body: (
            <p>
              Disputes about damage, loss, late returns, or condition are between the users involved. LendLoop may, at
              its discretion, review reports and take moderation action, but is not obliged to mediate or resolve
              disputes.
            </p>
          ),
        },
        {
          id: "changes",
          title: "Changes and contact",
          body: (
            <p>
              We may update these Terms from time to time. The date above shows the latest version. Continued use of
              LendLoop after changes take effect means you accept the updated Terms. Questions can be sent through the
              contact details on your account communications.
            </p>
          ),
        },
      ]}
    />
  );
}
