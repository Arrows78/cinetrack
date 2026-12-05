import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import type { VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/shared/lib/cn";
import { buttonVariants } from "@/components/ui/button-variants";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner and disables the button. Ignored when `asChild` is set — Slot requires a single child. */
  isLoading?: boolean;
}

// The label is transparent while loading, so the spinner carries the variant's own text colour.
const SPINNER_COLOR = {
  default: "text-primary-foreground",
  secondary: "text-secondary-foreground",
  destructive: "text-destructive-foreground",
  authPrimary: "text-primary-foreground",
  outline: "text-foreground",
  ghost: "text-foreground",
} as const;

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, disabled, children, ...props }, ref) => {
    if (asChild) {
      return (
        <Slot ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props}>
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        className={cn(
          buttonVariants({ variant, size, className }),
          "relative transition-colors",
          // The label and any icon keep their place (so the width never changes)
          // but turn transparent while loading; the spinner fades in over them.
          isLoading && "text-transparent"
        )}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {children}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-fast",
            SPINNER_COLOR[variant ?? "default"],
            isLoading ? "opacity-100" : "opacity-0"
          )}
        >
          <LoaderCircle className="size-4 animate-spin" />
        </span>
      </button>
    );
  }
);

Button.displayName = "Button";

export { Button };
