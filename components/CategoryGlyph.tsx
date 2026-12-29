import type { ReactNode } from "react";

/** Line glyphs per category, used on tool cards instead of stock photos. */
const paths: Record<string, ReactNode> = {
  "power tools": (
    <>
      <path d="M14 30h30l6 8v8H30l-4 18h-8l2-18h-6z" />
      <path d="M50 34h10v12H50" />
      <path d="M22 38h10" />
      <circle cx="24" cy="58" r="2" />
    </>
  ),
  garden: (
    <>
      <path d="M24 62 52 22" />
      <path d="M48 18c8 2 12 8 10 16-8-1-12-7-10-16z" />
      <path d="M20 50c-6 4-6 12 0 16 6-4 6-12 0-16z" />
      <path d="M40 66h24" />
    </>
  ),
  kitchen: (
    <>
      <path d="M22 36h36v22a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z" />
      <path d="M14 40h8M58 40h8" />
      <path d="M34 28c0-4 4-4 4-8M44 28c0-4 4-4 4-8" />
    </>
  ),
  camping: (
    <>
      <path d="M12 62 40 18l28 44z" />
      <path d="M40 18v44" />
      <path d="M32 62l8-16 8 16" />
    </>
  ),
  ladders: (
    <>
      <path d="M26 14 20 66M54 14l6 52" />
      <path d="M25 26h30M24 38h32M22 50h36M21 62h38" />
    </>
  ),
  cleaning: (
    <>
      <path d="M46 14 34 44" />
      <path d="M24 44h22l6 22H18z" />
      <path d="M26 52v8M34 52v10M42 52v8" />
    </>
  ),
  other: (
    <>
      <path d="M20 58 50 28" />
      <path d="M46 18c6 0 12 4 14 10l-8 2 4 6-8 4-4-6-4 4-4-6z" />
      <circle cx="22" cy="58" r="5" />
    </>
  ),
};

export function CategoryGlyph({ category, className = "" }: { category: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 80 80"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[category] ?? paths.other}
    </svg>
  );
}
