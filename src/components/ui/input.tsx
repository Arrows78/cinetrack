import * as React from "react";
import type { VariantProps } from "class-variance-authority";
import { inputVariants } from "@/components/ui/input-variants";
import { cn } from "@/shared/lib/cn";

export interface InputProps extends Omit<React.ComponentProps<"input">, "size">, VariantProps<typeof inputVariants> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, size, ...props }, ref) => {
  return <input type={type} className={cn(inputVariants({ size }), className)} ref={ref} {...props} />;
});
Input.displayName = "Input";

export { Input };
