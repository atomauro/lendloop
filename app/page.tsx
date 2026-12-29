import { HomeContent } from "@/components/PublicBoard";
import { backendConfigured, clerkConfigured, convexUrl } from "@/lib/config";
import { absoluteUrl, siteDescription } from "@/lib/site";

export const dynamic = "force-dynamic";

const webApplication = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "LendLoop",
  description: siteDescription,
  url: absoluteUrl("/"),
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser",
  isAccessibleForFree: true,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

const structuredData = JSON.stringify(webApplication).replace(/</g, "\\u003c");

export default function HomePage() {
  return (
    <div className="space-y-16 md:space-y-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <HomeContent backendReady={Boolean(backendConfigured && convexUrl)} clerkEnabled={clerkConfigured} />
    </div>
  );
}
