"use client";

import { useFormStatus } from "react-dom";
import { cn } from "@/lib/cn";
import { Button, type ButtonProps } from "./button";

const control =
  "w-full rounded-lg border border-line-input bg-surface px-3 text-[15px] text-ink placeholder:text-ink-3 outline-none transition-[border-color,box-shadow] duration-150 focus:border-focus focus:shadow-[0_0_0_3px_var(--brand-soft)] disabled:bg-ground disabled:text-ink-3";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-[13px] font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="text-xs text-ink-3">{hint}</span> : null}
    </label>
  );
}

export function Input({ className, ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, "h-10", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, "resize-y py-2.5 leading-snug", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, "h-10 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22><path d=%22M1 1l5 5 5-5%22 stroke=%22%234b5769%22 stroke-width=%221.6%22 fill=%22none%22/></svg>')] bg-[length:12px_8px] bg-[position:right_12px_center] bg-no-repeat pr-9", className)} {...rest}>
      {children}
    </select>
  );
}

export function Checkbox({ label, className, ...rest }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn("flex items-center gap-3 text-[15px] text-ink", className)}>
      <input type="checkbox" className="size-5 rounded accent-[var(--ink)]" {...rest} />
      {label}
    </label>
  );
}

/** Submit button that shows progress while its form's action runs. */
export function SubmitButton({ children, pendingText, ...rest }: ButtonProps & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || rest.disabled} aria-busy={pending} {...rest}>
      {pending ? (pendingText ?? children) : children}
    </Button>
  );
}
