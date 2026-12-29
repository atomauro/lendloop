"use client";

import type React from "react";
import {
  Drill,
  Flower2,
  CookingPot,
  Tent,
  SprayCan,
  Wrench,
  type LucideIcon,
} from "lucide-react";

// lucide has no ladder glyph in this version; a small line ladder keeps the set consistent.
const LadderIcon = (({ className, strokeWidth = 1.8, ...rest }: React.SVGProps<SVGSVGElement> & { strokeWidth?: number }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...rest}
  >
    <path d="M7 3 5 21M17 3l2 18" />
    <path d="M6.6 7h10.8M6.2 11h11.6M5.8 15h12.4M5.4 19h13.2" />
  </svg>
)) as unknown as LucideIcon;

const icons: Record<string, LucideIcon> = {
  "power tools": Drill,
  garden: Flower2,
  kitchen: CookingPot,
  camping: Tent,
  ladders: LadderIcon,
  cleaning: SprayCan,
  other: Wrench,
};

export function categoryIcon(category: string): LucideIcon {
  return icons[category] ?? Wrench;
}

export function CategoryIcon({
  category,
  className = "h-4 w-4",
  strokeWidth = 1.8,
}: {
  category: string;
  className?: string;
  strokeWidth?: number;
}) {
  const props = { className, strokeWidth, "aria-hidden": true } as const;
  switch (category) {
    case "power tools":
      return <Drill {...props} />;
    case "garden":
      return <Flower2 {...props} />;
    case "kitchen":
      return <CookingPot {...props} />;
    case "camping":
      return <Tent {...props} />;
    case "ladders":
      return <LadderIcon {...props} />;
    case "cleaning":
      return <SprayCan {...props} />;
    default:
      return <Wrench {...props} />;
  }
}
