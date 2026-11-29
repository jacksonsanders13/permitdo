"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action-state";
import { useSheet } from "./ui/sheet";

/**
 * A form bound to a server action that returns ActionState. Shows a toast with the result
 * and closes the surrounding sheet on success. React resets the form after a successful action.
 */
export function ActionForm({
  action,
  children,
  className,
  keepOpen,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  keepOpen?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const sheet = useSheet();
  const router = useRouter();

  useEffect(() => {
    if (!state.at) return;
    if (state.error) {
      toast.error(state.error);
      return;
    }
    if (state.goTo && state.hard) {
      window.location.assign(state.goTo);
      return;
    }
    if (state.message) toast.success(state.message);
    if (!keepOpen) sheet?.close();
    if (state.goTo) router.push(state.goTo);
    // Only react to a new result, not to sheet identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.at]);

  return (
    <form action={formAction} className={className}>
      {children}
    </form>
  );
}
