import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { DIALOG_CONTENT_CLASSNAME, DIALOG_OVERLAY_CLASSNAME } from "@/components/ui/sheet";
import { cn } from "@/shared/lib/cn";

/**
 * The one small, centred modal of the app: a confirmation, a short form, a
 * preview. `Dialog` + `DialogContent` (portal, backdrop, panel — with the shared
 * enter/exit animation) + `DialogTitle` + `DialogDescription` + `DialogFooter`,
 * so a new dialog is its content, not a fresh copy of the Radix wiring and its
 * classes. An edge-anchored panel is a `Sheet`; a floating picker a `Popover`.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogClose = DialogPrimitive.Close;

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className={DIALOG_OVERLAY_CLASSNAME} />
    <DialogPrimitive.Content ref={ref} className={cn(DIALOG_CONTENT_CLASSNAME, className)} {...props} />
  </DialogPrimitive.Portal>
));
DialogContent.displayName = "DialogContent";

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("shrink-0 font-display text-heading-sm font-bold", className)}
    {...props}
  />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("mt-2 text-body-sm leading-6 text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = "DialogDescription";

/** The action row at the bottom: stacked (primary last-in-DOM first on a phone), side by side from `sm`. */
export function DialogFooter({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  return (
    <div className={cn("mt-5 flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />
  );
}
