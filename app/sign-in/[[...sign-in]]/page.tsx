import type { Metadata } from "next";
import { ClerkLoaded, ClerkLoading, SignIn } from "@clerk/nextjs";
import { AuthSkeleton } from "@/components/Skeletons";
import { AuthShell, AuthUnavailable } from "@/components/AuthShell";
import { backendConfigured } from "@/lib/config";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to LendLoop to borrow tools or lend your own.",
  alternates: { canonical: "/sign-in" },
  openGraph: {
    type: "website",
    siteName: "LendLoop",
    title: "Sign in · LendLoop",
    description: "Sign in to LendLoop to borrow tools or lend your own.",
    url: "/sign-in",
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "LendLoop — Borrow what you need. Lend what you don't." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sign in · LendLoop",
    description: "Sign in to LendLoop to borrow tools or lend your own.",
    images: ["/twitter-image"],
  },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function SignInPage() {
  return (
    <AuthShell eyebrow="Members" title="Sign in to lend or borrow">
      {backendConfigured ? (
        <>
          <ClerkLoading>
            <AuthSkeleton />
          </ClerkLoading>
          <ClerkLoaded>
          <SignIn
            routing="path"
            path="/sign-in"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/board"
            signUpFallbackRedirectUrl="/board"
          />
          </ClerkLoaded>
        </>
      ) : (
        <AuthUnavailable />
      )}
    </AuthShell>
  );
}
