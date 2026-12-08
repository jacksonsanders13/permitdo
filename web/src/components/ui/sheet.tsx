"use client";

import { Dialog } from "@base-ui/react/dialog";
import { createContext, useContext, useState } from "react";
import { cn } from "@/lib/cn";
import { buttonVariants, type ButtonProps } from "./button";

const SheetContext = createContext<{ close: () => void } | null>(null);
/** Lets a form inside a sheet close it after a successful save. */
export const useSheet = () => useContext(SheetContext);

/** Right-hand side sheet for adding and editing (base-ui Dialog underneath: focus trap, Esc, scroll lock). */
export function Sheet({
  title,
  description,
  trigger,
  triggerProps,
  children,
  defaultOpen = false,
}: {
  defaultOpen?: boolean;
  title: string;
  description?: string;
  trigger: React.ReactNode;
  triggerProps?: Pick<ButtonProps, "intent" | "size" | "disabled" | "className">;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        disabled={triggerProps?.disabled}
        className={cn(buttonVariants({ intent: triggerProps?.intent ?? "secondary", size: triggerProps?.size ?? "sm" }), triggerProps?.className)}
      >
        {trigger}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="sheet-backdrop fixed inset-0 z-40 bg-[rgb(31_37_44_/_0.45)]" />
        <Dialog.Popup className="sheet-panel fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-line bg-surface shadow-[-12px_0_32px_-12px_rgb(15_26_42_/_0.25)] outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
            <div className="min-w-0">
              <Dialog.Title className="display text-[22px] text-ink">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-sm text-ink-2">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close className={cn(buttonVariants({ intent: "quiet", size: "sm" }), "-mr-3")} aria-label="Close">
              Close
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <SheetContext.Provider value={{ close: () => setOpen(false) }}>{children}</SheetContext.Provider>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
