import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "press inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-45",
  {
    variants: {
      intent: {
        primary: "bg-brand text-white hover:bg-brand-deep",
        secondary: "border border-line-strong bg-surface text-ink hover:bg-ground",
        quiet: "text-ink-2 hover:bg-ground hover:text-ink",
        danger: "text-fail hover:bg-fail-bg",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-5 text-[15px]",
      },
    },
    defaultVariants: { intent: "primary", size: "md" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;

export function Button({ intent, size, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ intent, size }), className)} {...rest} />;
}
