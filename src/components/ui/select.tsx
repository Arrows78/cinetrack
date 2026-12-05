import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/shared/lib/cn";

// The trigger carries the visible box — border, background, radius — so it
// matches an Input/Button of the same size.
const selectVariants = cva(
  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 text-left text-body-sm text-foreground ring-offset-background transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/30 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:text-[16px]",
  {
    variants: {
      size: {
        default: "h-10",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
);

/** What `onChange` receives: the part of a change event every caller reads. */
export interface SelectChangeEvent {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
}

export interface SelectProps
  extends
    Omit<React.ComponentProps<"button">, "size" | "value" | "defaultValue" | "onChange" | "children">,
    VariantProps<typeof selectVariants> {
  /** The chosen option's value. Numbers are compared as text, like a native select. */
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SelectChangeEvent) => void;
  /** `<option value="…">label</option>` elements, exactly as for a native select. */
  children?: React.ReactNode;
  name?: string;
}

interface ParsedOption {
  value: string;
  label: React.ReactNode;
  disabled: boolean;
}

/** Reads the `<option>` children (through fragments and mapped arrays) into a list. */
function parseOptions(children: React.ReactNode): ParsedOption[] {
  const options: ParsedOption[] = [];
  const visit = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(child))
        return;
      if (child.type === React.Fragment) return visit(child.props.children);
      if (child.type !== "option") return;
      const { value, disabled, children: label } = child.props;
      options.push({
        value: String(value ?? (typeof label === "string" ? label : "")),
        label,
        disabled: Boolean(disabled),
      });
    });
  };
  visit(children);
  return options;
}

const TYPEAHEAD_RESET_MS = 600;

/**
 * A select drawn in the design system instead of the platform's own control
 * (whose menu ignores the theme, accent and language). Same props as a native
 * `<select>` — `value`, `onChange` reading `event.target.value`, `<option>`
 * children — so a call site does not change.
 *
 * WAI-ARIA select-only combobox: the trigger is a `combobox` opening a
 * `listbox`; arrows, Home/End and typing move through the options, Enter or
 * Space picks, Escape closes and returns focus to the trigger.
 */
const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    { className, size, value, defaultValue, onChange, children, name, disabled, id, onKeyDown, ...props },
    forwardedRef
  ) => {
    const listboxId = React.useId();
    const generatedTriggerId = React.useId();
    const triggerId = id ?? generatedTriggerId;
    const options = React.useMemo(() => parseOptions(children), [children]);
    const [internalValue, setInternalValue] = React.useState(String(defaultValue ?? ""));
    const current = value !== undefined ? String(value) : internalValue;
    const selected = options.find((option) => option.value === current);
    const [open, setOpen] = React.useState(false);
    const [activeIndex, setActiveIndex] = React.useState(0);
    const optionRefs = React.useRef<Array<HTMLDivElement | null>>([]);
    const typeahead = React.useRef({ text: "", timer: 0 });

    const enabledIndexes = options.flatMap((option, index) => (option.disabled ? [] : [index]));

    const choose = (option: ParsedOption) => {
      if (option.disabled) return;
      if (value === undefined) setInternalValue(option.value);
      onChange?.({ target: { value: option.value, name }, currentTarget: { value: option.value, name } });
      setOpen(false);
    };

    const focusOption = (index: number) => {
      setActiveIndex(index);
      optionRefs.current[index]?.focus();
    };

    const onOpenChange = (next: boolean) => {
      if (next) {
        const selectedIndex = options.findIndex((option) => option.value === current && !option.disabled);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? 0));
      }
      setOpen(next);
    };

    const step = (from: number, direction: 1 | -1) => {
      const position = enabledIndexes.indexOf(from);
      const next = enabledIndexes[position + direction];
      return next ?? from;
    };

    const onListKeyDown = (event: React.KeyboardEvent) => {
      const first = enabledIndexes[0];
      const last = enabledIndexes[enabledIndexes.length - 1];
      if (first === undefined || last === undefined) return;
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          return focusOption(step(activeIndex, 1));
        case "ArrowUp":
          event.preventDefault();
          return focusOption(step(activeIndex, -1));
        case "Home":
          event.preventDefault();
          return focusOption(first);
        case "End":
          event.preventDefault();
          return focusOption(last);
        case "Enter":
        case " ": {
          event.preventDefault();
          const option = options[activeIndex];
          if (option) choose(option);
          return;
        }
        case "Tab":
          setOpen(false);
          return;
      }
      // Typing jumps to the next option starting with what was typed.
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        window.clearTimeout(typeahead.current.timer);
        typeahead.current.text += event.key.toLowerCase();
        typeahead.current.timer = window.setTimeout(() => {
          typeahead.current.text = "";
        }, TYPEAHEAD_RESET_MS);
        const text = typeahead.current.text;
        const labelOf = (option: ParsedOption) => (typeof option.label === "string" ? option.label : option.value);
        const ordered = [
          ...enabledIndexes.filter((i) => i > activeIndex),
          ...enabledIndexes.filter((i) => i <= activeIndex),
        ];
        const match = ordered.find((i) => {
          const option = options[i];
          return option !== undefined && labelOf(option).toLowerCase().startsWith(text);
        });
        if (match !== undefined) focusOption(match);
      }
    };

    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            ref={forwardedRef}
            id={triggerId}
            type="button"
            role="combobox"
            data-value={current}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? listboxId : undefined}
            disabled={disabled}
            className={cn(selectVariants({ size }), className)}
            onKeyDown={(event) => {
              onKeyDown?.(event);
              if (event.defaultPrevented) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                onOpenChange(true);
              }
            }}
            {...props}
          >
            <span className="truncate">{selected?.label}</span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          // The panel is only a frame around the listbox (which carries the
          // name and the semantics), not a dialog of its own.
          role="presentation"
          // The menu is as wide as the field it opens from.
          className="max-h-72 w-[var(--radix-popover-trigger-width)] min-w-40 overflow-y-auto p-1"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            optionRefs.current[activeIndex]?.focus();
          }}
        >
          <div id={listboxId} role="listbox" tabIndex={-1} aria-labelledby={triggerId}>
            {options.map((option, index) => {
              const isSelected = option.value === current;
              return (
                <div
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  role="option"
                  data-value={option.value}
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => choose(option)}
                  onKeyDown={onListKeyDown}
                  onPointerMove={() => !option.disabled && index !== activeIndex && focusOption(index)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-body-sm focus-visible:outline-none focus-visible:bg-foreground/[0.06] aria-disabled:cursor-default aria-disabled:opacity-50 pointer-coarse:min-h-11",
                    isSelected && "font-medium text-primary"
                  )}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
                </div>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    );
  }
);
Select.displayName = "Select";

export { Select };
