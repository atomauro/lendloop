import type { Metadata } from "next";
import { ClerkLoaded, ClerkLoading, SignUp } from "@clerk/nextjs";
import { AuthSkeleton } from "@/components/Skeletons";
import { AuthShell, AuthUnavailable } from "@/components/AuthShell";
import { backendConfigured } from "@/lib/config";

export const metadata: Metadata = {
  title: "Sign up",
  description: "Create a LendLoop account to share tools with your neighbors.",
  alternates: { canonical: "/sign-up" },
  openGraph: {
    type: "website",
    siteName: "LendLoop",
    title: "Sign up · LendLoop",
    description: "Create a LendLoop account to share tools with your neighbors.",
    url: "/sign-up",
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "LendLoop — Borrow what you need. Lend what you don't." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sign up · LendLoop",
    description: "Create a LendLoop account to share tools with your neighbors.",
    images: ["/twitter-image"],
  },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function SignUpPage() {
  return (
    <AuthShell eyebrow="Join the block" title="Create your LendLoop account">
      {backendConfigured ? (
        <>
          <ClerkLoading>
            <AuthSkeleton />
          </ClerkLoading>
          <ClerkLoaded>
          <SignUp
            routing="path"
            path="/sign-up"
            signInUrl="/sign-in"
            fallbackRedirectUrl="/board"
            signInFallbackRedirectUrl="/board"
          />
          </ClerkLoaded>
        </>
      ) : (
        <AuthUnavailable />
      )}
    </AuthShell>
  );
}
