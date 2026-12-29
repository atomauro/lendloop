import { useId } from "react";

type EmblemProps = {
  className?: string;
  /** Adds the ll-draw / ll-tick classes the preloader timeline animates. */
  animated?: boolean;
  strokeWidth?: number;
};

// Two chain links on a diagonal. Link A runs lower-left to upper-right.
const A = { x: 40, y: 80, w: 84, h: 40, rx: 20 };
const B = { x: 76, y: 80, w: 84, h: 40, rx: 20 };

/**
 * LendLoop mark: two interlocking chain links inside a ring of precision ticks,
 * like a workshop dial. Link A passes over link B at the top crossing and under
 * it at the bottom crossing, which is what makes them read as linked.
 */
export function LoopEmblem({ className, animated = false, strokeWidth = 3 }: EmblemProps) {
  const uid = "ll-emblem-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  const draw = animated ? "ll-draw" : undefined;
  return (
    <svg viewBox="0 0 200 200" className={className} fill="none" aria-hidden="true">
      <defs>
        {/* Hide link B where link A crosses over it (top crossing, around x=88,y=80). */}
        <mask id={uid} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
          <rect x="0" y="0" width="200" height="200" fill="white" />
          <rect x="76" y="66" width="24" height="26" fill="black" />
        </mask>
      </defs>
      <g className={animated ? "ll-ticks" : undefined} style={{ transformOrigin: "100px 100px" }}>
        {ticks.map((i) => {
          const major = i % 5 === 0;
          return (
            <line
              key={i}
              x1="100"
              y1={major ? 6 : 10}
              x2="100"
              y2={major ? 18 : 15}
              stroke="currentColor"
              strokeWidth={major ? 1.6 : 0.8}
              opacity={major ? 0.9 : 0.45}
              transform={`rotate(${i * 6} 100 100)`}
            />
          );
        })}
      </g>
      <circle className={draw} cx="100" cy="100" r="76" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
      <g transform="rotate(-32 100 100)">
        {/* Link B (right), interrupted at the top crossing */}
        <rect
          className={draw}
          x={B.x}
          y={B.y}
          width={B.w}
          height={B.h}
          rx={B.rx}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          mask={`url(#${uid})`}
        />
        {/* Link A (left), drawn on top */}
        <rect
          className={draw}
          x={A.x}
          y={A.y}
          width={A.w}
          height={A.h}
          rx={A.rx}
          stroke="currentColor"
          strokeWidth={strokeWidth}
        />
        {/* Bottom crossing: link B passes over link A, so redraw B's lower arc there. */}
        <path
          className={draw}
          d="M80 112 C 84 118.5, 91 120, 97 120"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      </g>
      <circle className={animated ? "ll-core" : undefined} cx="100" cy="100" r="2.6" fill="currentColor" />
    </svg>
  );
}
