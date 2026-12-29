"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "../ThemeProvider";

export function useChartTheme() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return {
    dark,
    grid: dark ? "#1f2330" : "#e2e6ee",
    axis: dark ? "#7e8694" : "#647084",
    acc: dark ? "#17a4f3" : "#0284c7",
    good: dark ? "#3dd598" : "#059669",
    warn: dark ? "#f5b942" : "#d97706",
    bad: dark ? "#ff6b6b" : "#dc2626",
    violet: dark ? "#a78bfa" : "#7c3aed",
    muted: dark ? "#42485a" : "#cbd2df",
    cursor: dark ? "rgba(255,255,255,0.04)" : "rgba(2,132,199,0.06)",
  };
}

type TipProps = {
  active?: boolean;
  label?: string | number;
  payload?: { name?: string; value?: number | string; color?: string; payload?: Record<string, unknown> }[];
  suffix?: string;
};

export function ChartTooltip({ active, payload, label, suffix }: TipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="chart-tooltip">
      {label !== undefined && <p className="chart-tooltip-label">{String(label)}</p>}
      <ul>
        {payload.map((p, i) => (
          <li key={i}>
            <span className="chart-dot" style={{ background: p.color }} />
            <span className="text-ink-2">{p.name}</span>
            <span className="ml-auto font-semibold tabular-nums text-ink">
              {p.value}
              {suffix ?? ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function shortDay(d: string) {
  const date = new Date(d + "T00:00:00Z");
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function ChartCard({ title, meta, children, empty }: { title: string; meta?: ReactNode; children: ReactNode; empty?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
      className="surface flex min-w-0 flex-col p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-ink">{title}</h3>
        {meta && <p className="mono text-[0.66rem] uppercase tracking-[0.12em] text-ink-3">{meta}</p>}
      </div>
      <div className="min-h-[260px] w-full flex-1">{empty ? <p className="py-16 text-center text-sm text-ink-3">No activity in this range.</p> : children}</div>
    </motion.section>
  );
}

export function ActivityChart({ data, bucketDays }: { data: { date: string; requests: number; approved: number; completed: number }[]; bucketDays: number }) {
  const t = useChartTheme();
  const reduce = useReducedMotion();
  const empty = data.every((d) => d.requests + d.completed === 0);
  return (
    <ChartCard title="Borrow requests & completed loans" meta={bucketDays > 1 ? "weekly" : "daily"} empty={empty}>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="ll-req-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={t.acc} stopOpacity={0.35} />
              <stop offset="100%" stopColor={t.acc} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDay} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={18} />
          <YAxis allowDecimals={false} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: t.cursor }} labelFormatter={(l) => shortDay(String(l))} />
          <Legend wrapperStyle={{ fontSize: 12, color: t.axis }} iconType="circle" />
          <Area type="monotone" dataKey="requests" name="Requests" stroke={t.acc} strokeWidth={2} fill="url(#ll-req-fill)" isAnimationActive={!reduce} />
          <Bar dataKey="completed" name="Completed loans" fill={t.good} radius={[4, 4, 0, 0]} barSize={14} isAnimationActive={!reduce} />
          <Line type="monotone" dataKey="approved" name="Approved" stroke={t.violet} strokeWidth={2} dot={false} isAnimationActive={!reduce} />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function CategoryChart({ data }: { data: { category: string; tools: number; requests: number; loans: number }[] }) {
  const t = useChartTheme();
  const reduce = useReducedMotion();
  const empty = data.every((d) => d.tools + d.requests + d.loans === 0);
  return (
    <ChartCard title="Tools & activity by category" meta="hover a bar" empty={empty}>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke={t.grid} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="category" width={84} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: t.cursor }} />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
          <Bar dataKey="tools" name="Tools" fill={t.acc} radius={[0, 4, 4, 0]} isAnimationActive={!reduce} />
          <Bar dataKey="requests" name="Requests" fill={t.violet} radius={[0, 4, 4, 0]} isAnimationActive={!reduce} />
          <Bar dataKey="loans" name="Loans" fill={t.good} radius={[0, 4, 4, 0]} isAnimationActive={!reduce} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function StatusDonut({ data }: { data: { key: string; label: string; value: number }[] }) {
  const t = useChartTheme();
  const reduce = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const colors: Record<string, string> = { pending: t.warn, approved: t.acc, declined: t.bad, cancelled: t.muted, returned: t.good };
  const total = data.reduce((s, d) => s + d.value, 0);
  const shown = active !== null ? data[active] : null;
  return (
    <ChartCard title="Request & loan status" meta={total + " total"} empty={total === 0}>
      <div className="relative">
        <ResponsiveContainer width="100%" height={230}>
          <PieChart>
            <Pie
              data={data.filter((d) => d.value > 0)}
              dataKey="value"
              nameKey="label"
              innerRadius={62}
              outerRadius={92}
              paddingAngle={3}
              stroke="none"
              isAnimationActive={!reduce}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              {data
                .filter((d) => d.value > 0)
                .map((d, i) => (
                  <Cell key={d.key} fill={colors[d.key] ?? t.acc} opacity={active === null || active === i ? 1 : 0.45} style={{ cursor: "pointer", outline: "none" }} />
                ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl leading-none text-ink">{shown ? shown.value : total}</span>
          <span className="mono mt-1 text-[0.62rem] uppercase tracking-[0.12em] text-ink-3">{shown ? shown.label : "total"}</span>
        </div>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-2 text-ink-2">
            <span className="chart-dot" style={{ background: colors[d.key] ?? t.acc }} />
            <span className="truncate">{d.label}</span>
            <span className="ml-auto font-semibold tabular-nums text-ink">{d.value}</span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

/** Counts up to a number; respects reduced motion. */
export function AnimatedNumber({ value, suffix = "", decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => v.toFixed(decimals) + suffix);
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.9, ease: [0.2, 0.8, 0.2, 1] });
    return () => controls.stop();
  }, [value, reduce, mv, suffix, decimals]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}
