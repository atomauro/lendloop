"use client";

import { ChevronDown } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef } from "react";

/** Native select with one consistently aligned chevron in both themes. */
export const Select = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<"select">>(
  function Select({ className = "", ...props }, ref) {
    const auto = className.includes("w-auto");
    const responsive = className.includes("sm:w-52");
    const margin = className.split(/\s+/).includes("mt-1.5");
    const control = className.replace(/\bmt-1\.5\b/g, "").trim();
    return (
      <span className={"ll-select" + (auto ? " is-auto" : "") + (responsive ? " is-sort" : "") + (margin ? " mt-1.5" : "")}>
        <select {...props} ref={ref} className={`${control} ll-select-control appearance-none pr-10`} />
        <ChevronDown className="ll-select-chevron h-4 w-4 text-ink-2" aria-hidden="true" />
      </span>
    );
  },
);
