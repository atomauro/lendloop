"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { useMemo, type ReactNode } from "react";
import { Toaster } from "sileo";
import { ThemeProvider, useTheme } from "@/components/ThemeProvider";

const sans = "var(--font-dm-sans), -apple-system, BlinkMacSystemFont, sans-serif";

const darkClerkAppearance = {
  variables: {
    colorPrimary: "#17a4f3",
    colorPrimaryForeground: "#0a0b0d",
    colorDanger: "#ff6b6b",
    colorSuccess: "#3dd598",
    colorWarning: "#17a4f3",
    colorNeutral: "#ffffff",
    colorForeground: "#ffffff",
    colorMuted: "#0e1015",
    colorMutedForeground: "#c8cdd6",
    colorBackground: "#12141a",
    colorInput: "#0e1015",
    colorInputForeground: "#ffffff",
    colorBorder: "#1f2330",
    colorRing: "#17a4f3",
    colorShadow: "#000000",
    colorModalBackdrop: "rgba(10, 11, 13, 0.78)",
    colorShimmer: "rgba(255, 255, 255, 0.08)",
    fontFamily: sans,
    fontFamilyButtons: sans,
    fontFamilyMono: "var(--font-jetbrains), ui-monospace, SFMono-Regular, Menlo, monospace",
    borderRadius: "0.5rem",
  },
  elements: {
    card: "bg-elev text-ink shadow-none",
    cardBox: "overflow-hidden rounded-xl border border-rule",
    headerTitle: "text-ink tracking-[-0.02em]",
    headerSubtitle: "text-ink-2",
    formButtonPrimary: "bg-acc font-bold text-acc-ink hover:bg-acc-2",
    formFieldInput: "rounded-lg border border-rule bg-panel text-ink",
    formFieldLabel: "text-ink-2",
    socialButtonsBlockButton: "border border-rule bg-elev text-ink hover:border-rule-hi",
    footer: "bg-panel",
    footerActionText: "text-ink-2",
    footerActionLink: "text-acc",
    userButtonPopoverCard: "rounded-xl border border-rule bg-elev text-ink",
    userButtonPopoverActionButton: "text-ink-2 hover:text-ink",
  },
};

const lightClerkAppearance = {
  variables: {
    ...darkClerkAppearance.variables,
    colorPrimary: "#0284c7",
    colorPrimaryForeground: "#ffffff",
    colorDanger: "#dc2626",
    colorSuccess: "#059669",
    colorWarning: "#0284c7",
    colorNeutral: "#0a0b0d",
    colorForeground: "#0a0b0d",
    colorMuted: "#f7f8fa",
    colorMutedForeground: "#3b4252",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#0a0b0d",
    colorBorder: "#e2e6ee",
    colorRing: "#0284c7",
    colorShadow: "#0f172a",
    colorModalBackdrop: "rgba(10, 11, 13, 0.36)",
    colorShimmer: "rgba(10, 11, 13, 0.06)",
  },
  elements: darkClerkAppearance.elements,
};

export function Providers({
  children,
  convexUrl,
  clerkEnabled,
}: {
  children: ReactNode;
  convexUrl?: string;
  clerkEnabled: boolean;
}) {
  return (
    <ThemeProvider>
      <AppProviders convexUrl={convexUrl} clerkEnabled={clerkEnabled}>
        {children}
      </AppProviders>
      <ThemedToaster />
    </ThemeProvider>
  );
}

function AppProviders({
  children,
  convexUrl,
  clerkEnabled,
}: {
  children: ReactNode;
  convexUrl?: string;
  clerkEnabled: boolean;
}) {
  const { theme } = useTheme();
  const convex = useMemo(() => (convexUrl ? new ConvexReactClient(convexUrl) : null), [convexUrl]);

  if (!clerkEnabled || !convex) return <>{children}</>;

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      appearance={theme === "light" ? lightClerkAppearance : darkClerkAppearance}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/board"
      signUpFallbackRedirectUrl="/board"
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}

function ThemedToaster() {
  const { theme } = useTheme();
  const options = useMemo(
    () => ({
      fill: theme === "light" ? "#ffffff" : "#12141a",
      roundness: 12,
      duration: 4500,
      autopilot: { expand: 120, collapse: 4000 },
    }),
    [theme],
  );
  return <Toaster position="bottom-right" theme={theme} offset={16} options={options} />;
}
