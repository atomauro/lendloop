import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Providers } from "./providers";
import { HeaderAuth } from "@/components/HeaderAuth";
import { clerkConfigured, convexUrl } from "@/lib/config";

export const metadata: Metadata = {
  title: "LendLoop | Borrow what you need. Lend what you don't.",
  description: "A neighborhood tool-lending board.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <Providers convexUrl={convexUrl} clerkEnabled={clerkConfigured}>
          <header className="border-b border-ink/10 bg-white/70 backdrop-blur">
            <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <span aria-hidden className="inline-block h-3 w-3 rounded-full bg-moss" />
                LendLoop
              </Link>
              <nav className="flex items-center gap-4 text-sm">
                <Link href="/board" className="text-ink/70 hover:text-ink">
                  Board
                </Link>
                <HeaderAuth enabled={clerkConfigured} />
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-5xl px-5 py-10">{children}</main>
          <footer className="mx-auto max-w-5xl px-5 pb-10 text-xs text-ink/50">
            LendLoop is a neighborhood tool-lending board. Owners decide who borrows their tools.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
