import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { SettingToggle } from "@/components/ui/setting-toggle";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { PLATFORMS } from "@/shared/constants/discover";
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("availability.editorTitle")}</DialogTitle>
        <DialogDescription className="shrink-0">{t("availability.editorDescription", { title })}</DialogDescription>
        <RadioGroup
          className="mt-4"
          label={t("availability.editorScopeLabel")}
          value={mode}
          onValueChange={setMode}
          disabled={isSaving}
          options={MODES.map((option) => ({
            value: option,
            label: t(`availability.mode.${option}`),
            description: modeDescription(option),
          }))}
        />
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
        <DialogFooter>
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
