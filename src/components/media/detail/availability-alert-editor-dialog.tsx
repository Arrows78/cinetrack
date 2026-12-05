import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { SettingToggle } from "@/components/ui/setting-toggle";
import { DIALOG_CONTENT_CLASSNAME, DIALOG_OVERLAY_CLASSNAME } from "@/components/ui/sheet";
import { PLATFORMS } from "@/shared/constants/discover";
import { cn } from "@/shared/lib/cn";
import { alertProviderMode, providerIdsForMode, type AlertProviderMode } from "@/shared/utils/alert-providers";

const MODES: AlertProviderMode[] = ["any", "mine", "custom"];

/**
 * Chooses which streaming services an availability alert waits for: any
 * service, the profile's own (Settings → Streaming services), or a set picked
 * for this one title. Saving switches the alert on with that selection, so it
 * doubles as the way to create an alert with a non-default scope.
 */
export function AvailabilityAlertEditorDialog({
  open,
  onOpenChange,
  title,
  initialProviderIds,
  myServicesCount,
  isSaving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The title the alert is for, named in the dialog's description. */
  title: string;
  /** The alert's stored selection (`[]` when it has none yet — the "My streaming services" default). */
  initialProviderIds: number[];
  /** How many streaming services the profile has picked in Settings, to say what "mine" currently covers. */
  myServicesCount: number;
  isSaving: boolean;
  onSave: (providerIds: number[]) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<AlertProviderMode>(() => alertProviderMode(initialProviderIds));
  const [customIds, setCustomIds] = useState<number[]>(() =>
    alertProviderMode(initialProviderIds) === "custom" ? initialProviderIds : []
  );
  // Starts over from the stored selection every time the dialog opens, without
  // an effect (same reset-on-transition as LogWatchDialog).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const initialMode = alertProviderMode(initialProviderIds);
      setMode(initialMode);
      setCustomIds(initialMode === "custom" ? initialProviderIds : []);
    }
  }

  const toggleCustom = (providerId: number) =>
    setCustomIds((current) =>
      current.includes(providerId) ? current.filter((id) => id !== providerId) : [...current, providerId]
    );
  const needsSelection = mode === "custom" && customIds.length === 0;

  const modeDescription = (option: AlertProviderMode) => {
    if (option === "mine") {
      return myServicesCount > 0
        ? t("availability.modeMineDescription", { count: myServicesCount })
        : t("availability.modeMineEmptyDescription");
    }
    return t(option === "any" ? "availability.modeAnyDescription" : "availability.modeCustomDescription");
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={DIALOG_OVERLAY_CLASSNAME} />
        <DialogPrimitive.Content className={DIALOG_CONTENT_CLASSNAME}>
          <DialogPrimitive.Title className="shrink-0 font-display text-heading-sm font-bold">
            {t("availability.editorTitle")}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1 shrink-0 text-body-sm leading-6 text-muted-foreground">
            {t("availability.editorDescription", { title })}
          </DialogPrimitive.Description>
          <div role="radiogroup" aria-label={t("availability.editorScopeLabel")} className="mt-4 grid gap-2">
            {MODES.map((option) => {
              const selected = mode === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMode(option)}
                  className={cn(
                    "rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected ? "border-primary bg-primary/[0.06]" : "border-border hover:bg-foreground/[0.04]"
                  )}
                >
                  <span className="block text-body-sm font-semibold">{t(`availability.mode.${option}`)}</span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">{modeDescription(option)}</span>
                </button>
              );
            })}
          </div>
          {mode === "custom" ? (
            <div className="mt-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label={t("availability.modeCustomGroupLabel")}>
                {PLATFORMS.map((platform) => (
                  <SettingToggle
                    key={platform.id}
                    label={platform.label}
                    pressed={customIds.includes(platform.id)}
                    disabled={isSaving}
                    onPressedChange={() => toggleCustom(platform.id)}
                  />
                ))}
              </div>
              {needsSelection ? (
                <p className="mt-2 text-caption text-muted-foreground">{t("availability.modeCustomNeedsOne")}</p>
              ) : null}
            </div>
          ) : null}
          <div className="mt-5 flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={needsSelection || isSaving}
              isLoading={isSaving}
              onClick={() => onSave(providerIdsForMode(mode, customIds))}
            >
              {t("availability.editorSave")}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
