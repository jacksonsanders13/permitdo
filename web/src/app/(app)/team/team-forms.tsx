"use client";

import { ActionForm } from "@/components/action-form";
import { Field, Input, SubmitButton } from "@/components/ui/form";
import { inviteMember, removeMember, revokeInvite } from "./actions";

export function InviteForm() {
  return (
    <ActionForm action={inviteMember} className="flex flex-col gap-3 sm:flex-row sm:items-end" showMessage>
      <Field label="Email" className="flex-1"><Input name="email" type="email" required autoComplete="off" placeholder="office@yourcompany.com" /></Field>
      <SubmitButton pendingText="Inviting…">Invite</SubmitButton>
    </ActionForm>
  );
}

export function RevokeInviteButton({ inviteId }: { inviteId: string }) {
  return (
    <ActionForm action={revokeInvite} keepOpen>
      <input type="hidden" name="invite_id" value={inviteId} />
      <SubmitButton intent="quiet" size="sm" pendingText="Canceling…">Cancel invite</SubmitButton>
    </ActionForm>
  );
}

export function RemoveMemberButton({ memberId, email }: { memberId: string; email: string }) {
  return (
    <ActionForm action={removeMember} keepOpen>
      <input type="hidden" name="member_id" value={memberId} />
      <SubmitButton intent="quiet" size="sm" pendingText="Removing…" aria-label={`Remove ${email}`}>Remove</SubmitButton>
    </ActionForm>
  );
}
