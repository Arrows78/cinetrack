import { useTranslation } from "react-i18next";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { PopSwap } from "@/components/motion/pop-swap";
import { haptics } from "@/shared/lib/haptics";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useAddToLibraryToggle } from "@/features/library/use-add-to-library-toggle";
import type { MediaSummary } from "@/types/media";

export function AddToLibraryButton({ media }: { media: MediaSummary }) {
  const { t } = useTranslation();
  const { isInLibrary, toggle, isSaving, confirmingForceRemove, setConfirmingForceRemove, confirmForceRemove } =
    useAddToLibraryToggle(media);

  return (
    <>
      <Button
        variant={isInLibrary ? "secondary" : "default"}
        onClick={() => {
          haptics.tap();
          void toggle();
        }}
        disabled={isSaving}
      >
        <PopSwap stateKey={isInLibrary}>
          {isInLibrary ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
        </PopSwap>
        {isInLibrary ? t("media.inLibrary") : t("media.addToLibrary")}
      </Button>
      <ConfirmDialog
        open={confirmingForceRemove}
        onOpenChange={(open) => !open && !isSaving && setConfirmingForceRemove(open)}
        title={t("library.removeConfirmTitle")}
        description={t("library.removeConfirmDescription")}
        confirmLabel={t("library.remove")}
        cancelLabel={t("common.cancel")}
        isConfirming={isSaving}
        onConfirm={() => void confirmForceRemove()}
      />
    </>
  );
}
