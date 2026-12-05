import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Asks whether marking one episode watched should also catch up the
 * still-unwatched episodes before it in the same season — surfaced by
 * useEpisodeSeenBacklogPrompt whenever such episodes exist. Not a
 * ConfirmDialog: both choices are constructive (mark one, or mark several),
 * not a destructive action needing a cancel path — closing the dialog
 * without picking either just leaves everything untouched.
 */
export function MarkPreviousEpisodesDialog({
  open,
  onOpenChange,
  previousCount,
  onOnlyThis,
  onIncludePrevious,
  isApplying,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previousCount: number;
  onOnlyThis: () => void;
  onIncludePrevious: () => void;
  isApplying?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("media.markPreviousTitle")}</DialogTitle>
        <DialogDescription>{t("media.markPreviousDescription", { count: previousCount })}</DialogDescription>
        <div className="mt-5 flex shrink-0 flex-col gap-2">
          <Button type="button" isLoading={isApplying} onClick={onIncludePrevious}>
            {t("media.markPreviousIncludeCta", { count: previousCount })}
          </Button>
          <Button type="button" variant="outline" disabled={isApplying} onClick={onOnlyThis}>
            {t("media.markPreviousOnlyThisCta")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
