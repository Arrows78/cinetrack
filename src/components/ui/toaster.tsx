import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTimer,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";
import { TOAST_DURATION_MS, useToast } from "@/components/ui/use-toast";

// "default" has no current caller, so it stays icon-less rather than
// inventing a glyph nothing renders yet.
const ICON_BY_VARIANT: Partial<Record<string, LucideIcon>> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
};

// Mounted once at the app root (see main.tsx) — every toast(...) call
// anywhere in the app renders through this single ToastProvider/Viewport.
export function Toaster() {
  const { t } = useTranslation();
  const { toasts, dismiss, pause, resume } = useToast();

  return (
    <ToastProvider>
      {toasts.map(({ id, title, description, action, variant, ...props }) => {
        const Icon = variant ? ICON_BY_VARIANT[variant] : undefined;
        return (
          <Toast
            key={id}
            variant={variant}
            // The countdown is use-toast's (so it can pause while the toast is
            // read), not Radix's: Radix's own timer is switched off.
            duration={Infinity}
            onOpenChange={(open) => !open && dismiss(id)}
            onPointerEnter={() => pause(id)}
            onPointerLeave={() => resume(id)}
            onFocus={() => pause(id)}
            onBlur={() => resume(id)}
            {...props}
          >
            {/* Color comes from the Toast root's own text-success/text-destructive
                (see toastVariants) — currentColor, no separate color class needed. */}
            {Icon ? <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> : null}
            <div className="grid min-w-0 flex-1 gap-1">
              {title ? <ToastTitle>{title}</ToastTitle> : null}
              {description ? <ToastDescription>{description}</ToastDescription> : null}
            </div>
            {action}
            <ToastClose closeLabel={t("common.close")} />
            <ToastTimer durationMs={TOAST_DURATION_MS} />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
