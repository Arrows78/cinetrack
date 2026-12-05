import * as React from "react";
import { cn } from "@/shared/lib/cn";

export type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size">;

const STROKE = "currentColor";

// A native checkbox underneath (full keyboard and screen-reader semantics, works
// controlled or not), drawn by us: the box fills and a check is drawn into it.
// The drawing is pure CSS off the input's own :checked state (`peer-checked`),
// so it needs no React state and the reduced-motion rule flattens it.
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(({ className, ...props }, ref) => (
  <span className="relative inline-flex size-4 shrink-0">
    <input
      ref={ref}
      type="checkbox"
      className={cn(
        "peer size-4 shrink-0 cursor-pointer appearance-none rounded border border-border bg-background transition-colors duration-fast checked:border-primary checked:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 text-primary-foreground peer-checked:[&>path]:[stroke-dashoffset:0]"
    >
      <path
        d="M3.5 8.5l3 3 6-6.5"
        pathLength={1}
        stroke={STROKE}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="[stroke-dasharray:1] [stroke-dashoffset:1] transition-[stroke-dashoffset] duration-fast ease-out-expo"
      />
    </svg>
  </span>
));
Checkbox.displayName = "Checkbox";
