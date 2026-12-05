import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";

/**
 * A small modal for attaching an optional per-watch note at the exact
 * moment a movie or a single episode gets marked watched. The backend
 * writes `note` once, in the same transaction as the watched-state
 * transition (see toggle_movie_seen_with_note_impl /
 * apply_episodes_and_log_impl in src-tauri/src/progress/repository.rs) — a
 * note can never be attached after the fact, so `onConfirm` here always
 * means "mark this watched, with this note", never an edit. Confirming
 * with an empty textarea is the same as marking watched without a note.
 */
export function AddWatchNoteDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (note: string) => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState("");
  // Resets the draft the moment `open` flips to false, without an effect
  // (see https://react.dev/learn/you-might-not-need-an-effect#adjusting-
  // some-state-when-a-prop-changes) — the caller closes this dialog itself
  // right after onConfirm fires, so this only ever clears a cancelled or
  // already-submitted draft, never one still being typed.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setNote("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("media.addWatchNoteTitle")}</DialogTitle>
        <DialogDescription className="shrink-0">{t("media.addWatchNoteDescription")}</DialogDescription>
        <Textarea
          className="mt-4 min-h-24"
          aria-label={t("media.addWatchNoteLabel")}
          placeholder={t("media.addWatchNotePlaceholder")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          // This dialog's sole field: autofocusing it the moment the dialog
          // opens is the expected behavior, not a distraction.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="button" onClick={() => onConfirm(note.trim())}>
            {t("media.markAsSeen")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
