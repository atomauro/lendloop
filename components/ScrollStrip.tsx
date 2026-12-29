"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";

type Props = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  active: string;
  wrapperClassName?: string;
  children: ReactNode;
};

/** Horizontal navigation that scrolls only its own strip, never the page. */
export function ScrollStrip({ active, wrapperClassName = "", className = "", children, onClick, ...props }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const reduce = useReducedMotion();
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  const center = useCallback((item: HTMLElement | null, smooth: boolean) => {
    const el = ref.current;
    if (!el || !item || !window.matchMedia("(max-width: 767px)").matches) return;
    const box = el.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const left = Math.min(max, Math.max(0, el.scrollLeft + rect.left - box.left - (el.clientWidth - rect.width) / 2));
    el.scrollTo({ left, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, [reduce]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const selected = el.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]');
    center(selected, initialized.current);
    initialized.current = true;
    updateEdges();
  }, [active, center, updateEdges]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(el);
    el.addEventListener("scroll", updateEdges, { passive: true });
    updateEdges();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", updateEdges);
    };
  }, [updateEdges]);

  return (
    <div className={"ll-strip-wrap " + wrapperClassName}>
      <div
        {...props}
        ref={ref}
        className={"ll-strip overflow-x-auto max-md:snap-x max-md:snap-mandatory " + className}
        onClick={(event) => {
          onClick?.(event);
          const target = event.target;
          if (!(target instanceof Element)) return;
          const item = target.closest<HTMLElement>("button, a");
          if (item && event.currentTarget.contains(item)) center(item, true);
        }}
      >
        {children}
      </div>
      <span aria-hidden="true" className={"ll-strip-fade ll-strip-fade-left" + (edges.left ? " is-visible" : "")} />
      <span aria-hidden="true" className={"ll-strip-fade ll-strip-fade-right" + (edges.right ? " is-visible" : "")} />
    </div>
  );
}
