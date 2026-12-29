import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";
import { SetupNotice } from "@/components/SetupNotice";
import { backendConfigured, clerkConfigured } from "@/lib/config";

export const metadata: Metadata = {
  title: "Admin console",
  description: "LendLoop admin console: KPIs, users, tools, loans, KYC, and audit log.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!backendConfigured) return <SetupNotice />;
  return <AdminShell clerkEnabled={clerkConfigured}>{children}</AdminShell>;
}
