import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function readAllowed(): boolean {
  if (typeof document === "undefined") return true;
  // The app's own "Reduce animations" setting (ThemeController puts this class
  // on <html>), then the OS setting: either one turns motion off.
  if (document.documentElement.classList.contains("reduce-motion")) return false;
  return !(typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches);
}

function subscribe(onChange: () => void): () => void {
  const media = typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null;
  media?.addEventListener("change", onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => {
    media?.removeEventListener("change", onChange);
    observer.disconnect();
  };
}

/**
 * Whether decorative motion may play. Framer Motion's own `MotionConfig`
 * already flattens transforms when motion is off, but not what it animates
 * outside a `motion.*` element (a number counting up, an SVG path drawing) —
 * those read this instead, and jump to their end state when it is false.
 */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(subscribe, readAllowed, () => true);
}
