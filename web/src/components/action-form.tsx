"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action-state";
import { useSheet } from "./ui/sheet";

type WithValues = ActionState & { values?: [string, string][] };

/**
 * A form bound to a server action that returns ActionState.
 * - Success: toast, close the surrounding sheet (unless keepOpen), optional navigation.
 * - Error: keep what the user typed (React clears a form after any completed action, so we put the
 *   values back), and show the message inside the form. Inline forms (keepOpen) use a toast instead.
 */
export function ActionForm({
  action,
  children,
  className,
  keepOpen,
  showMessage,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  keepOpen?: boolean;
  /** Keep the success message on screen inside the form (e.g. "Sign-in link sent"), not only as a toast. */
  showMessage?: boolean;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(async (prev: WithValues, fd: FormData): Promise<WithValues> => {
    const res = await action(prev, fd);
    // Toast here, not in the effect: a successful action often removes this very form (a finished
    // setup step, a deleted row), and an unmounted component never runs its effect.
    if (res.error && keepOpen) toast.error(res.error);
    if (!res.error && res.message && !(res.goTo && res.hard)) toast.success(res.message);
    // Navigate here too, for the same reason: the form may be gone (e.g. the empty state it lived in
    // was replaced by the refreshed list) before its effect could run.
    if (!res.error && res.goTo) {
      if (res.hard) window.location.assign(res.goTo);
      else router.push(res.goTo);
    }
    if (!res.error) return res;
    const values: [string, string][] = [];
    fd.forEach((v, k) => typeof v === "string" && values.push([k, v]));
    return { ...res, values };
  }, {});
  const formRef = useRef<HTMLFormElement>(null);
  const sheet = useSheet();

  useEffect(() => {
    if (!state.at) return;
    if (state.error) {
      restore(formRef.current, state.values ?? []);
      return;
    }
    if (state.goTo && state.hard) return; // a full page load is already under way
    if (!keepOpen) sheet?.close();
    // Only react to a new result, not to sheet identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.at]);

  return (
    <form ref={formRef} action={formAction} className={className}>
      {children}
      {state.error && !keepOpen ? (
        <p role="alert" className="col-span-full rounded-xl bg-fail-bg px-4 py-3 text-sm text-fail-ink">
          {state.error}
        </p>
      ) : null}
      {showMessage && state.ok && state.message ? (
        <p role="status" className="col-span-full rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

/** Put submitted values back after React's automatic form reset. */
function restore(form: HTMLFormElement | null, values: [string, string][]) {
  if (!form) return;
  const byName = new Map<string, string[]>();
  for (const [k, v] of values) byName.set(k, [...(byName.get(k) ?? []), v]);
  for (const el of Array.from(form.elements)) {
    const input = el as HTMLInputElement;
    if (!input.name || input.type === "hidden" || input.type === "submit") continue;
    const vals = byName.get(input.name);
    if (input.type === "checkbox") input.checked = !!vals;
    else if (vals) input.value = vals[0];
  }
}
