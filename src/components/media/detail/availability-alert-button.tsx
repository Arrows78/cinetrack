import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bell, BellOff, SlidersHorizontal } from "lucide-react";
import { AvailabilityAlertEditorDialog } from "@/components/media/detail/availability-alert-editor-dialog";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/use-toast";
import { useAvailabilityAlert } from "@/features/availability/use-availability-alerts";
import { usePreferences } from "@/features/preferences/use-preferences";
import { notificationService } from "@/features/desktop";
import { DEFAULT_PREFERRED_REGION } from "@/shared/constants/discover";
import { logger } from "@/shared/lib/logger";
import { errorMessage } from "@/shared/lib/errors";
import type { MediaSummary } from "@/types/media";

// The quick button creates the alert with no providers of its own — "My
// streaming services", which follows the Settings selection as it changes
// (and any service while none is picked). A different scope is the editor's.
const DEFAULT_ALERT_PROVIDER_IDS: number[] = [];

export function AvailabilityAlertButton({ media }: { media: MediaSummary }) {
  const { t } = useTranslation();
  const preferences = usePreferences();
  const region = preferences.data?.region ?? DEFAULT_PREFERRED_REGION;
  const alert = useAvailabilityAlert(media, region, DEFAULT_ALERT_PROVIDER_IDS);
  const [editing, setEditing] = useState(false);

  // The permission prompt itself only ever appears once per OS session — a
  // silent no-op on a denial would leave the button looking broken on every
  // later click, with no way to tell "denied" from "just didn't work".
  const ensurePermission = async () => {
    if (await notificationService.requestPermission()) return true;
    toast({ description: t("availability.notificationPermissionDenied"), variant: "error" });
    return false;
  };

  const toggle = async () => {
    if (!alert.data && !(await ensurePermission())) return;
    await alert.toggle();
  };

  const save = async (providerIds: number[]) => {
    if (!alert.data && !(await ensurePermission())) return;
    try {
      await alert.save(providerIds);
      setEditing(false);
    } catch (error) {
      logger.warn(`[availability] Could not save the alert providers: ${errorMessage(error)}`);
      toast({ description: t("availability.editorSaveFailed"), variant: "error" });
    }
  };

  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant={alert.data ? "secondary" : "outline"}
        isLoading={alert.isSaving}
        disabled={alert.isSaving}
        onClick={() => void toggle()}
      >
        {alert.data ? <BellOff className="mr-2 size-4" /> : <Bell className="mr-2 size-4" />}
        {alert.data ? t("availability.disableAlert") : t("availability.alert")}
      </Button>
      <IconTooltip label={t("availability.editProviders")}>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={t("availability.editProviders")}
          disabled={alert.isSaving}
          onClick={() => setEditing(true)}
        >
          <SlidersHorizontal className="size-4" />
        </Button>
      </IconTooltip>
      <AvailabilityAlertEditorDialog
        open={editing}
        onOpenChange={setEditing}
        title={media.title}
        initialProviderIds={alert.data?.providerIds ?? DEFAULT_ALERT_PROVIDER_IDS}
        myServicesCount={preferences.data?.preferredProviderIds?.length ?? 0}
        isSaving={alert.isSaving}
        onSave={(providerIds) => void save(providerIds)}
      />
    </div>
  );
}
