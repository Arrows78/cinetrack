import { Button } from "@/components/ui/button";
import type { ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { useRestoreFocus } from "@/components/ui/use-restore-focus";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  isConfirming?: boolean;
  confirmVariant?: ButtonProps["variant"];
}

/**
 * Generic destructive-action confirmation modal. Every irreversible action
 * in the app (deleting a list, removing a library entry, overwriting data
 * on backup import, ...) should route through this rather than firing on
 * click: an accidental click must never be enough to lose data.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  isConfirming = false,
  confirmVariant = "destructive",
}: ConfirmDialogProps) {
  const restoreFocus = useRestoreFocus();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...restoreFocus}>
        <DialogTitle>{title}</DialogTitle>
        {description ? (
          // min-h-0 lets this shrink below its content's intrinsic height
          // (the flexbox default is min-height:auto, which would otherwise
          // ignore max-h-[85vh] on the parent and keep growing) — without
          // it, an unexpectedly long description (e.g. a generated list of
          // names) grew the dialog past the viewport, and with a fixed
          // top-1/2/-translate-y-1/2 position that pushed the title and
          // buttons off-screen entirely instead of just looking cramped.
          <DialogDescription className="min-h-0 overflow-y-auto">{description}</DialogDescription>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isConfirming}>
            {cancelLabel}
          </Button>
          <Button type="button" variant={confirmVariant} isLoading={isConfirming} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
