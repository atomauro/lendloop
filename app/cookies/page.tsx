import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "How LendLoop uses essential cookies and local storage. No third-party advertising or tracking.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Cookie Policy"
      updated="December 28, 2026"
      current="/cookies"
      intro="This policy explains how LendLoop uses cookies and similar browser storage. We keep it simple: only what the service needs to work."
      sections={[
        {
          id: "what",
          title: "What cookies are",
          body: (
            <p>
              Cookies are small text files stored by your browser. Similar technologies, such as local storage, keep
              small pieces of information on your device.
            </p>
          ),
        },
        {
          id: "essential",
          title: "Strictly necessary cookies",
          body: (
            <>
              <p>These are required for sign-in, session security, and fraud prevention. They cannot be switched off without breaking the service.</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li><strong>Clerk session cookies</strong> keep you signed in and protect your session.</li>
                <li><strong>Security cookies</strong> help prevent cross-site request forgery and abuse.</li>
              </ul>
            </>
          ),
        },
        {
          id: "preferences",
          title: "Preference storage",
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong>Theme:</strong> remembers whether you chose light or dark mode.</li>
              <li><strong>Intro:</strong> remembers whether you have seen the welcome animation.</li>
              <li><strong>Cookie notice:</strong> remembers that you acknowledged this notice.</li>
            </ul>
          ),
        },
        {
          id: "tracking",
          title: "No advertising or third-party tracking",
          body: (
            <p>
              LendLoop does not use advertising cookies, third-party analytics trackers, or cross-site tracking. If this
              ever changes, we will update this policy and ask for consent where required.
            </p>
          ),
        },
        {
          id: "control",
          title: "Managing cookies",
          body: (
            <p>
              You can block or delete cookies and clear local storage in your browser settings. Blocking essential
              cookies will prevent you from signing in. Learn more about how we handle personal information in our{" "}
              <Link href="/privacy" className="font-semibold text-ink underline underline-offset-2 hover:text-acc">Privacy Policy</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
