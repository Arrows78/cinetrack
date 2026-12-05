import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/shared/lib/cn";

export type SheetSide = "left" | "right" | "top" | "bottom";
export type SheetSize = "sm" | "md" | "lg" | "xl";

// Each side slides in from its own edge and back out to it (keyframes in
// styles/index.css, same family as the dialogs'); the full class names are
// written out so Tailwind can see them.
const sideClasses: Record<SheetSide, string> = {
  left: "inset-y-0 left-0 h-full border-r data-[state=open]:[animation:sheet-in-from-left_var(--duration-base)_var(--ease-out-expo)_both] data-[state=closed]:[animation:sheet-out-to-left_var(--duration-fast)_ease-in_both]",
  right:
    "inset-y-0 right-0 h-full border-l data-[state=open]:[animation:sheet-in-from-right_var(--duration-base)_var(--ease-out-expo)_both] data-[state=closed]:[animation:sheet-out-to-right_var(--duration-fast)_ease-in_both]",
  top: "inset-x-0 top-0 w-full border-b data-[state=open]:[animation:sheet-in-from-top_var(--duration-base)_var(--ease-out-expo)_both] data-[state=closed]:[animation:sheet-out-to-top_var(--duration-fast)_ease-in_both]",
  bottom:
    "inset-x-0 bottom-0 w-full border-t data-[state=open]:[animation:sheet-in-from-bottom_var(--duration-base)_var(--ease-out-expo)_both] data-[state=closed]:[animation:sheet-out-to-bottom_var(--duration-fast)_ease-in_both]",
};

const horizontalSizeClasses: Record<SheetSize, string> = {
  sm: "w-[86%] max-w-sm",
  md: "w-[90%] max-w-md",
  lg: "w-[92%] max-w-lg",
  xl: "w-[94%] max-w-2xl",
};

const verticalSizeClasses: Record<SheetSize, string> = {
  sm: "h-[36vh] max-h-[36rem]",
  md: "h-[50vh] max-h-[44rem]",
  lg: "h-[66vh] max-h-[52rem]",
  xl: "h-[82vh] max-h-[60rem]",
};

export function Sheet(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />;
}

export const SheetTrigger = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Trigger>
>((props, ref) => <DialogPrimitive.Trigger ref={ref} {...props} />);
SheetTrigger.displayName = DialogPrimitive.Trigger.displayName;

export const SheetClose = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Close>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Close>
>((props, ref) => <DialogPrimitive.Close ref={ref} {...props} />);
SheetClose.displayName = DialogPrimitive.Close.displayName;

// Shared with ConfirmDialog's own Radix overlay — the two aren't the same
// component (ConfirmDialog doesn't use SheetOverlay), so this constant is
// the seam that keeps their backdrop treatment from drifting apart.
export const DIALOG_OVERLAY_CLASSNAME =
  "fixed inset-0 z-overlay bg-background/80 backdrop-blur-sm data-[state=open]:[animation:overlay-in_var(--duration-fast)_ease-out_both] data-[state=closed]:[animation:overlay-out_var(--duration-fast)_ease-in_both]";

// Shared by every small, centered Radix Dialog in the app (ConfirmDialog,
// AddWatchNoteDialog, MarkPreviousEpisodesDialog) — none of them build on
// Sheet itself (they're centered modals, not edge-anchored sheets), but
// without this constant their near-identical DialogPrimitive.Content
// className had drifted into three separately hand-typed copies.
export const DIALOG_CONTENT_CLASSNAME =
  "fixed left-1/2 top-1/2 z-modal flex max-h-[85vh] w-[90%] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col rounded-shell border border-border bg-background/95 p-5 shadow-2xl focus:outline-none data-[state=open]:[animation:dialog-in_var(--duration-fast)_var(--ease-out-expo)_both] data-[state=closed]:[animation:dialog-out_var(--duration-fast)_ease-in_both]";

export const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay ref={ref} className={cn(DIALOG_OVERLAY_CLASSNAME, className)} {...props} />
));
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const SheetTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("font-display text-heading-sm font-bold", className)} {...props} />
));
SheetTitle.displayName = DialogPrimitive.Title.displayName;

export const SheetDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-body-sm leading-6 text-muted-foreground", className)}
    {...props}
  />
));
SheetDescription.displayName = DialogPrimitive.Description.displayName;

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("space-y-1.5 pr-10 text-left", className)} {...props} />;
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mt-auto flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  );
}

export type SheetContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  closeLabel: string;
  side?: SheetSide;
  size?: SheetSize;
};

export const SheetContent = React.forwardRef<React.ElementRef<typeof DialogPrimitive.Content>, SheetContentProps>(
  ({ className, children, closeLabel, side = "left", size = "sm", ...props }, ref) => {
    const isHorizontal = side === "left" || side === "right";

    return (
      <DialogPrimitive.Portal>
        <SheetOverlay />
        <DialogPrimitive.Content
          ref={ref}
          data-side={side}
          data-size={size}
          className={cn(
            "fixed z-modal flex flex-col overflow-y-auto border-border bg-background/95 p-5 shadow-2xl focus:outline-none",
            sideClasses[side],
            isHorizontal ? horizontalSizeClasses[size] : verticalSizeClasses[size],
            className
          )}
          {...props}
        >
          {children}
          <DialogPrimitive.Close className="absolute right-4 top-4 rounded-full p-2 transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  }
);
SheetContent.displayName = DialogPrimitive.Content.displayName;
