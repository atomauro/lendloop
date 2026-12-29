import type { Metadata, Viewport } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import "sileo/styles.css";
import "./globals.css";
import { Providers } from "./providers";
import { HeaderAuth } from "@/components/HeaderAuth";
import { AdminHeaderButton } from "@/components/AdminHeaderButton";
import { Preloader } from "@/components/Preloader";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { SiteHeader } from "@/components/SiteChrome";
import { NotificationBell } from "@/components/NotificationBell";
import { Footer } from "@/components/Footer";
import { CookieBanner } from "@/components/CookieBanner";
import { backendConfigured, clerkConfigured, convexUrl } from "@/lib/config";
import { siteDescription, siteTitle } from "@/lib/site";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: siteTitle, template: "%s · LendLoop" },
  description: siteDescription,
  applicationName: "LendLoop",
  keywords: [
    "LendLoop",
    "tool library",
    "tool lending",
    "borrow tools",
    "lend tools",
    "neighborhood sharing",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "LendLoop",
    title: siteTitle,
    description: siteDescription,
    url: "/",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#f7f8fa",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Runs before first paint: restores the theme and hides the page behind the preloader curtain.
const introBoot = `document.documentElement.dataset.intro="pending";(function(){var t="light";try{if(localStorage.getItem("lendloop-theme")==="dark")t="dark"}catch(e){}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="light"?"#f7f8fa":"#0a0b0d")})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${dmSans.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://upload.wikimedia.org" />
        <script dangerouslySetInnerHTML={{ __html: introBoot }} />
        <noscript>
          <style>{`.ll-preloader{display:none!important}html[data-intro="pending"] .ll-site{visibility:visible!important}html[data-intro="pending"] [data-reveal]{opacity:1!important}.media-asset{opacity:1!important}.media-loading{display:none!important}`}</style>
        </noscript>
      </head>
      <body className="min-h-screen font-sans antialiased">
        <Preloader />
        <Providers convexUrl={convexUrl} clerkEnabled={clerkConfigured}>
          <div className="ll-site flex min-h-screen flex-col">
            <SiteHeader
              backendReady={backendConfigured}
              adminButton={backendConfigured ? <AdminHeaderButton /> : null}
              notifications={backendConfigured ? <NotificationBell /> : null}
              auth={<HeaderAuth enabled={clerkConfigured} />}
            />
            <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-10 pb-24 md:py-14">{children}</main>
            <Footer />
            {backendConfigured && <MobileBottomNav />}
            <CookieBanner />
          </div>
        </Providers>
      </body>
    </html>
  );
}
