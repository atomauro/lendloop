import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How LendLoop collects, uses, stores, and protects personal information, including identity verification.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      updated="December 28, 2026"
      current="/privacy"
      intro="This policy explains what information LendLoop collects, why we use it, who processes it on our behalf, and the choices you have."
      sections={[
        {
          id: "collect",
          title: "Information we collect",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong>Account information:</strong> your name, email address, profile details, and role, provided when you sign in.</li>
              <li><strong>Activity:</strong> listings, loan requests, loans, returns, comments, likes, reviews, and moderation history.</li>
              <li><strong>Media:</strong> photos and short videos you upload to your listings.</li>
              <li><strong>Identity verification:</strong> verification status and limited results returned by our identity provider, if you choose to verify.</li>
              <li><strong>Technical data:</strong> basic logs and security information such as IP address and browser type, used to keep the service reliable and secure.</li>
            </ul>
          ),
        },
        {
          id: "auth",
          title: "Authentication with Clerk",
          body: (
            <p>
              Sign-in is handled by Clerk. Clerk processes your credentials and session tokens and sets strictly
              necessary cookies to keep you signed in and protect against abuse. LendLoop never sees or stores your
              password.
            </p>
          ),
        },
        {
          id: "storage",
          title: "Database and media storage with Convex",
          body: (
            <p>
              Application data is stored in Convex. Photos and videos you upload are kept in Convex file storage and
              served through secure links. Uploaded files are checked on the server for type and size, and files removed
              from a listing are deleted from storage when no other listing uses them.
            </p>
          ),
        },
        {
          id: "kyc",
          title: "Identity verification with Didit",
          body: (
            <>
              <p>
                If you choose to verify your identity, you are redirected to Didit (didit.me), which performs the ID
                document, liveness, and face match checks. Didit processes your document images and biometric data under
                its own privacy policy.
              </p>
              <p>
                LendLoop receives only the verification outcome, a session reference, and the type of document used. We
                do not store copies of your ID document or biometric data. The result is used to show a verification
                badge and to help neighbors decide whom to trust.
              </p>
            </>
          ),
        },
        {
          id: "use",
          title: "How we use information",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>To operate listings, requests, loans, calendars, comments, and reviews.</li>
              <li>To send notifications about requests, approvals, and returns.</li>
              <li>To keep the community safe through moderation, suspension, and audit logs.</li>
              <li>To maintain security, prevent abuse, and comply with legal obligations.</li>
            </ul>
          ),
        },
        {
          id: "sharing",
          title: "Sharing",
          body: (
            <p>
              We do not sell personal information. We share it only with service providers that help us run LendLoop
              (such as Clerk, Convex, Didit, and our hosting provider), when required by law, or to protect the rights
              and safety of users. Other neighbors see your display name, trust badges, listings, comments, and reviews.
            </p>
          ),
        },
        {
          id: "retention",
          title: "Data retention",
          body: (
            <p>
              We keep account and activity data while your account is active and as long as needed for loan history,
              safety, and legal purposes. Removed listings may be kept for moderation and restoration. Verification
              records are kept as long as needed to show your verification status.
            </p>
          ),
        },
        {
          id: "security",
          title: "Security",
          body: (
            <p>
              We use encrypted connections, role-based access controls enforced on the server, signed webhooks for
              verification updates, and strict validation of uploaded media. No system is perfectly secure, so please
              use a strong, unique sign-in method and tell us if you notice suspicious activity.
            </p>
          ),
        },
        {
          id: "rights",
          title: "Your rights and deletion",
          body: (
            <p>
              You may request access to, correction of, or deletion of your personal information, subject to applicable
              law. To delete your account and associated data, contact an administrator. Some records, such as loan
              history or moderation logs, may be retained where necessary for safety or legal reasons. See our{" "}
              <Link href="/cookies" className="font-semibold text-ink underline underline-offset-2 hover:text-acc">Cookie Policy</Link>{" "}
              for information about cookies and local storage.
            </p>
          ),
        },
        {
          id: "changes",
          title: "Changes to this policy",
          body: <p>We may update this policy. The date above shows the latest version.</p>,
        },
      ]}
    />
  );
}
