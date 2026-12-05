import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Panel } from "@/components/ui/panel";

/** A figure that rolls to its value: `value` is the number, `format` how it reads. */
export interface RollingValue {
  value: number;
  format?: (value: number) => string;
  /** Also rolls up from zero when the card first appears (a page opening), not only on later changes. */
  countUpOnMount?: boolean;
}

export function StatCard({
  label,
  value,
  rolling,
  helper,
  icon: Icon,
  boxed = false,
}: {
  label: string;
  /** What the card reads (also its tooltip). With `rolling`, the final text — what a counter lands on. */
  value: string;
  rolling?: RollingValue;
  // A plain string most of the time, but also takes a small element (e.g.
  // a delta/trend badge) — either renders fine inside the helper line below.
  helper?: ReactNode;
  /** Only meaningful with boxed — the unboxed variant has no room for one. */
  icon?: LucideIcon;
  // The Home page's compact accent-rule tile (default) and the Statistics
  // page's boxed Panel tile were, until this component, two hand-written
  // copies of the same label/value/helper shape — this flag is the seam
  // that keeps them from drifting apart again rather than a new one.
  boxed?: boolean;
}) {
  const figure = rolling ? (
    <AnimatedNumber value={rolling.value} format={rolling.format} countUpOnMount={rolling.countUpOnMount} />
  ) : (
    value
  );

  if (boxed) {
    return (
      <Panel asChild className="min-w-0">
        <article>
          {Icon ? <Icon className="size-5 text-primary" /> : null}
          <p className="mt-4 text-body-sm text-muted-foreground">{label}</p>
          {/* `truncate` + `title` is a no-op for the usual short numeric
              value, but keeps a longer one (a genre name, a title) from
              wrapping and pushing the card's height out of line with its
              siblings — the native title attribute is the same tooltip a
              hand-rolled version of this card already had. */}
          <p className="mt-1 truncate font-display text-page-title font-bold" title={value}>
            {figure}
          </p>
          {helper ? <p className="mt-1 text-caption text-muted-foreground">{helper}</p> : null}
        </article>
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-0.5 border-l-2 border-primary pl-4">
      <p className="text-overline font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="font-display text-page-title font-bold leading-none text-primary">{figure}</p>
      {helper ? <p className="mt-1 text-caption text-muted-foreground">{helper}</p> : null}
    </div>
  );
}
