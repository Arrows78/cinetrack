import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/shared/lib/cn";
import { INSTANT, SPRING } from "@/shared/motion/tokens";
import { useMotionAllowed } from "@/shared/motion/use-motion-allowed";

interface TourStep {
  // Matches a `data-tour="..."` attribute on the target element (see
  // sidebar-nav.tsx) — a plain selector rather than refs, since the targets
  // live in a sibling component tree (AppShell's sidebar) this component
  // has no other handle on.
  target: string;
  titleKey: string;
  bodyKey: string;
}

const TOUR_STEPS: TourStep[] = [
  { target: "tour-library", titleKey: "onboarding.tour.library.title", bodyKey: "onboarding.tour.library.body" },
  {
    target: "tour-watch-tonight",
    titleKey: "onboarding.tour.watchTonight.title",
    bodyKey: "onboarding.tour.watchTonight.body",
  },
  { target: "tour-settings", titleKey: "onboarding.tour.settings.title", bodyKey: "onboarding.tour.settings.body" },
  {
    target: "tour-profile-switcher",
    titleKey: "onboarding.tour.profileSwitcher.title",
    bodyKey: "onboarding.tour.profileSwitcher.body",
  },
];

const TOOLTIP_WIDTH = 320;
const GAP = 12;
const RING_PADDING = 6;

function findVisibleTarget(target: string): HTMLElement | null {
  // Every match, not the first: the same target can exist twice (the desktop
  // sidebar's link and the mobile tab bar's), and the first in the DOM is
  // often the one a breakpoint hides.
  const elements = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);
  return Array.from(elements).find(isVisible) ?? null;
}

function isVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  // Filters out a `display:none` target — e.g. the desktop sidebar below
  // the `lg` breakpoint (see app-shell.tsx) — rather than pointing the tour
  // at something the user can't actually see. This app-shell split is live
  // in the shipped desktop build, not vestigial (see CLAUDE.md), so a
  // narrow window shows the mobile tab bar's own targets instead.
  return rect.width > 0 && rect.height > 0;
}

/**
 * Minimal spotlight tour: a dimmed backdrop, a highlight ring around the
 * current target (plain `ring`/box-shadow, not an SVG cutout mask — this
 * doesn't need to be fancier than that), and a positioned tooltip card with
 * Back/Next/Skip. Steps whose target isn't currently visible are dropped
 * up front; if that leaves nothing to show, this renders nothing and
 * doesn't call `onFinish` (it calls `onUnavailable` instead, so the caller can
 * tell the user) — safe to just retry on a later launch.
 */
export function GuidedTour({ onFinish, onUnavailable }: { onFinish: () => void; onUnavailable?: () => void }) {
  const { t } = useTranslation();
  const motionAllowed = useMotionAllowed();
  // Only the steps (not their elements) are fixed at mount: the sidebar can
  // remount while the tour is open, which would leave a held element
  // detached, so the current target is looked up again on every step and
  // every layout change below.
  const [steps] = useState<TourStep[]>(() => TOUR_STEPS.filter((step) => findVisibleTarget(step.target) !== null));
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

  const currentStep = steps[index];

  // Nothing to point at (no target is visible on this screen): say so, so a
  // tour the user asked for never just does nothing.
  const hasNoSteps = steps.length === 0;
  useEffect(() => {
    if (hasNoSteps) onUnavailable?.();
  }, [hasNoSteps, onUnavailable]);

  useLayoutEffect(() => {
    if (!currentStep) return;
    const update = () => {
      // A target that is momentarily absent keeps the last known position
      // instead of collapsing the tour.
      const element = findVisibleTarget(currentStep.target);
      if (element) setRect(element.getBoundingClientRect());
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [currentStep]);

  // Escape always skips — a keyboard user shouldn't be trapped behind a
  // tour with no other way out short of clicking through every step.
  useEffect(() => {
    if (!currentStep) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onFinish();
        return;
      }
      // Tab and Shift+Tab cycle inside the card instead of leaving it.
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
      const first = focusable?.[0];
      const last = focusable?.[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentStep, onFinish]);

  // The tour is modal: keyboard focus moves into it when a step appears
  // (and again on every step change) instead of staying on the page behind
  // the backdrop, where Tab would walk through controls the user can't see.
  const hasDialog = Boolean(currentStep && rect);
  useEffect(() => {
    if (hasDialog) nextButtonRef.current?.focus();
  }, [hasDialog, index]);

  if (!currentStep || !rect) return null;

  const isLast = index === steps.length - 1;
  const placeBelow = rect.bottom + GAP + 140 <= window.innerHeight;
  const tooltipTop = placeBelow ? rect.bottom + GAP : Math.max(16, rect.top - GAP - 140);
  const tooltipLeft = Math.min(Math.max(16, rect.left), window.innerWidth - TOOLTIP_WIDTH - 16);

  return (
    <>
      <div className="fixed inset-0 z-command-palette bg-background/70" aria-hidden="true" />
      {/* The highlight travels to the next target instead of jumping (and
          is not animated in from nowhere on the first step). */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed z-command-palette rounded-2xl ring-2 ring-primary ring-offset-2 ring-offset-background"
        initial={false}
        animate={{
          top: rect.top - RING_PADDING,
          left: rect.left - RING_PADDING,
          width: rect.width + RING_PADDING * 2,
          height: rect.height + RING_PADDING * 2,
        }}
        transition={motionAllowed ? SPRING.gentle : INSTANT}
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t(currentStep.titleKey)}
        className={cn(
          "fixed z-command-palette rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-elevation-lg"
        )}
        style={{ width: TOOLTIP_WIDTH }}
        initial={false}
        animate={{ top: tooltipTop, left: tooltipLeft }}
        transition={motionAllowed ? SPRING.gentle : INSTANT}
      >
        <p className="text-caption text-muted-foreground">
          {t("onboarding.tour.stepCounter", { current: index + 1, total: steps.length })}
        </p>
        <p className="mt-1 font-semibold">{t(currentStep.titleKey)}</p>
        <p className="mt-1 text-body-sm text-muted-foreground">{t(currentStep.bodyKey)}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onFinish}>
            {t("onboarding.tour.skip")}
          </Button>
          <div className="flex gap-2">
            {index > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setIndex((current) => current - 1)}>
                {t("onboarding.tour.back")}
              </Button>
            )}
            <Button
              ref={nextButtonRef}
              type="button"
              variant="default"
              size="sm"
              onClick={() => (isLast ? onFinish() : setIndex((current) => current + 1))}
            >
              {isLast ? t("onboarding.tour.done") : t("onboarding.tour.next")}
            </Button>
          </div>
        </div>
      </motion.div>
    </>
  );
}
