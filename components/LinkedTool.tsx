"use client";

import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { sileo } from "sileo";
import { api } from "@/convex/_generated/api";
import { BorrowForm } from "./AllTools";
import { ToolDetailModal } from "./ToolDetailModal";

/** Opens a listing referenced by a notification link. */
export function LinkedTool({ toolParam, onClose }: { toolParam: string; onClose: () => void }) {
  const tools = useQuery(api.tools.listAll, {});
  const tool = tools?.find((t) => t._id === toolParam);
  const [borrow, setBorrow] = useState<{ id: NonNullable<typeof tool>["_id"]; name: string } | null>(null);
  const missing = tools !== undefined && !tool;

  useEffect(() => {
    if (!missing) return;
    sileo.warning({ title: "Listing unavailable", description: "This tool is no longer on the board." });
    onClose();
  }, [missing, onClose]);

  if (!tool) return null;
  if (borrow) {
    return <BorrowForm open toolId={borrow.id} toolName={borrow.name} onDone={onClose} onBack={() => setBorrow(null)} />;
  }
  return (
    <ToolDetailModal
      toolId={tool._id}
      open
      onClose={onClose}
      onBorrow={(t) => setBorrow({ id: t.id, name: t.name })}
    />
  );
}
