"use client";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/form";
import { acceptInvite } from "./actions";

export function AcceptInviteForm({ token }: { token: string }) {
  return (
    <ActionForm action={acceptInvite} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <SubmitButton size="lg" pendingText="Joining…">Accept the invite</SubmitButton>
    </ActionForm>
  );
}
