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
        // "Sign in with Apple" must be black per Apple's button guidelines.
        apple: "bg-black text-white hover:bg-[#1f1f1f]",
        // Only for the confirming click of a destructive action; red appears at the moment of commitment.
        danger: "bg-fail text-white hover:bg-fail-ink",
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
