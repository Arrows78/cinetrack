import * as React from "react";
import type { ToastActionElement, ToastProps } from "@/components/ui/toast";

const TOAST_LIMIT = 3;
/** How long a toast stays, hovered or focused time not counted (see pauseRemoval). Also the duration of the timer bar. */
export const TOAST_DURATION_MS = 5000;
const TOAST_REMOVE_DELAY = TOAST_DURATION_MS;

type ToasterToast = ToastProps & {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: ToastActionElement;
};

type Listener = (toasts: ToasterToast[]) => void;

let memoryState: ToasterToast[] = [];
const listeners = new Set<Listener>();
const timeouts = new Map<string, ReturnType<typeof setTimeout>>();
// What is left of a toast's time while it is hovered/focused, to pick up where it stopped.
const remaining = new Map<string, { left: number; startedAt: number }>();
let idCounter = 0;

function emit() {
  listeners.forEach((listener) => listener(memoryState));
}

function dismiss(id: string) {
  memoryState = memoryState.filter((toast) => toast.id !== id);
  const timeout = timeouts.get(id);
  if (timeout) {
    clearTimeout(timeout);
    timeouts.delete(id);
  }
  remaining.delete(id);
  emit();
}

function scheduleRemoval(id: string, delay = TOAST_REMOVE_DELAY) {
  if (timeouts.has(id)) return;
  const timeout = setTimeout(() => dismiss(id), delay);
  timeouts.set(id, timeout);
  remaining.set(id, { left: delay, startedAt: Date.now() });
}

/** Stops a toast's countdown while the viewer is reading it (hover or keyboard focus). */
function pauseRemoval(id: string) {
  const timeout = timeouts.get(id);
  const state = remaining.get(id);
  if (timeout === undefined || !state) return;
  clearTimeout(timeout);
  timeouts.delete(id);
  remaining.set(id, { left: Math.max(0, state.left - (Date.now() - state.startedAt)), startedAt: Date.now() });
}

/** Restarts the countdown from where `pauseRemoval` stopped it. */
function resumeRemoval(id: string) {
  const state = remaining.get(id);
  if (!state || timeouts.has(id)) return;
  scheduleRemoval(id, state.left);
}

export type ToastInput = Omit<ToasterToast, "id">;

export function toast(input: ToastInput): { id: string; dismiss: () => void } {
  idCounter += 1;
  const id = String(idCounter);
  const entry: ToasterToast = { ...input, id };

  memoryState = [entry, ...memoryState].slice(0, TOAST_LIMIT);
  emit();
  scheduleRemoval(id);

  return { id, dismiss: () => dismiss(id) };
}

export function useToast() {
  const [toasts, setToasts] = React.useState(memoryState);

  React.useEffect(() => {
    listeners.add(setToasts);
    return () => {
      listeners.delete(setToasts);
    };
  }, []);

  return { toasts, dismiss, pause: pauseRemoval, resume: resumeRemoval };
}
