import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { toDateInputValue, watchedAtForDay } from "@/shared/utils/watch-date";

/**
 * Logs one watch with its date and an optional note — the command palette's
 * "Log a watch…". Like AddWatchNoteDialog, the note is written once, with
 * the watch itself; the date can be any day up to today (Rust refuses a
 * future one too).
 */
export function LogWatchDialog({
  open,
  onOpenChange,
  title,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The title being logged, named in the dialog's description. */
  title: string;
  onConfirm: (watch: { watchedAt: string; note: string }) => void;
}) {
  const { t } = useTranslation();
  const today = toDateInputValue(new Date());
  const [day, setDay] = useState(today);
  const [note, setNote] = useState("");
  // Same reset-on-close-without-an-effect as AddWatchNoteDialog.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setDay(today);
      setNote("");
    }
  }
  const validDay = Boolean(day) && day <= today;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("media.logWatchTitle")}</DialogTitle>
        <DialogDescription className="shrink-0">{t("media.logWatchDescription", { title })}</DialogDescription>
        <label className="mt-4 grid gap-2 text-body-sm font-medium">
          {t("media.logWatchDateLabel")}
          <DatePicker value={day} max={today} onChange={setDay} label={t("media.logWatchDateLabel")} size="default" />
        </label>
        <Textarea
          className="mt-4 min-h-24"
          aria-label={t("media.addWatchNoteLabel")}
          placeholder={t("media.addWatchNotePlaceholder")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!validDay}
            onClick={() => onConfirm({ watchedAt: watchedAtForDay(day), note: note.trim() })}
          >
            {t("media.logWatchConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
