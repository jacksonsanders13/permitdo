"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteChat } from "@/app/(app)/(chat)/permits/actions";
import { Button } from "@/components/ui/button";

/** Two clicks: Delete, then the red "Delete chat" (red only at the moment of commitment). */
export function DeleteChat({ id, title }: { id: string; title: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  if (!confirming) {
    return <Button intent="quiet" size="sm" onClick={() => setConfirming(true)} aria-label={`Delete ${title}`}>Delete</Button>;
  }
  return (
    <span className="flex items-center gap-1">
      <Button
        intent="danger"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await deleteChat(id);
            if (!r.ok) {
              toast.error(r.message);
              setConfirming(false);
            } else toast.success("Chat deleted");
          })
        }
      >
        {pending ? "Deleting…" : "Delete chat"}
      </Button>
      <Button intent="quiet" size="sm" onClick={() => setConfirming(false)}>Keep</Button>
    </span>
  );
}
