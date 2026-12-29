// Static version of the LendLoop emblem for generated icons and social images.
export function BrandMark({ size, detailed = true }: { size: number; detailed?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" fill="none">
      {detailed && (
        <g stroke="#ffffff">
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0;
            return (
              <line
                key={i}
                x1="100"
                y1={major ? 6 : 10}
                x2="100"
                y2={major ? 18 : 15}
                strokeWidth={major ? 1.6 : 0.8}
                opacity={major ? 0.9 : 0.45}
                transform={`rotate(${i * 6} 100 100)`}
              />
            );
          })}
        </g>
      )}
      <circle cx="100" cy="100" r="76" stroke="#ffffff" strokeWidth={detailed ? 1.2 : 4} opacity="0.45" />
      <g transform="rotate(-32 100 100)">
        <rect
          x="76"
          y="80"
          width="84"
          height="40"
          rx="20"
          stroke="#17a4f3"
          strokeWidth={detailed ? 6 : 11}
          mask="url(#lendloop-brand-mask)"
        />
        <rect x="40" y="80" width="84" height="40" rx="20" stroke="#ffffff" strokeWidth={detailed ? 6 : 11} />
        <path
          d="M80 112 C 84 118.5, 91 120, 97 120"
          stroke="#17a4f3"
          strokeWidth={detailed ? 6 : 11}
          strokeLinecap="round"
        />
      </g>
      <defs>
        <mask id="lendloop-brand-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
          <rect x="0" y="0" width="200" height="200" fill="white" />
          <rect x="76" y="66" width="24" height="26" fill="black" />
        </mask>
      </defs>
      {detailed && <circle cx="100" cy="100" r="2.6" fill="#ffffff" />}
    </svg>
  );
}
