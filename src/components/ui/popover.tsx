import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/shared/lib/cn";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

/**
 * A floating panel anchored to its trigger, for a small interactive surface
 * (a date picker) that is not a modal: it closes on Escape or an outside
 * click and hands focus back to the trigger. It sits on `z-popover`, above a
 * Dialog or Sheet it may be opened from.
 */
export const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "start", sideOffset = 8, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-popover rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-elevation-lg focus-visible:outline-none [transform-origin:var(--radix-popover-content-transform-origin)] data-[state=open]:[animation:dialog-in_var(--duration-fast)_var(--ease-out-expo)_both] data-[state=closed]:[animation:dialog-out_var(--duration-fast)_ease-in_both]",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";
