import type { Metadata } from "next";
import { Board } from "@/components/Board";
import { SetupNotice } from "@/components/SetupNotice";
import { backendConfigured } from "@/lib/config";
import { BackButton } from "@/components/BackButton";

export const metadata: Metadata = {
  title: "Board",
  description: "Browse the tools available to borrow from neighbors on LendLoop.",
  alternates: { canonical: "/board" },
  openGraph: {
    type: "website",
    siteName: "LendLoop",
    title: "Board · LendLoop",
    description: "Browse the tools available to borrow from neighbors on LendLoop.",
    url: "/board",
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "LendLoop — Borrow what you need. Lend what you don't." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Board · LendLoop",
    description: "Browse the tools available to borrow from neighbors on LendLoop.",
    images: ["/twitter-image"],
  },
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default function BoardPage() {
  if (!backendConfigured) return <div className="space-y-5"><BackButton fallback="/" /><SetupNotice /></div>;
  return <Board />;
}
