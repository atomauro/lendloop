import { Board } from "@/components/Board";
import { SetupNotice } from "@/components/SetupNotice";
import { backendConfigured } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function BoardPage() {
  if (!backendConfigured) return <SetupNotice />;
  return <Board />;
}
