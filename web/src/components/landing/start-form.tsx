"use client";

import { useRef, useState } from "react";
import { Staked } from "@/components/lot";

/**
 * The landing page's one box, staked out on the lot: describe the job. It goes to /start, which
 * signs the contractor up (or straight into the app if they're signed in) and sends it as their
 * first message.
 */
export function StartForm({ id = "start-prompt", animate = false }: { id?: string; animate?: boolean }) {
  const [text, setText] = useState("");
  const form = useRef<HTMLFormElement>(null);
  return (
    <Staked animate={animate} className="w-full">
      <form ref={form} action="/start" method="post" className="flex flex-col gap-2 bg-surface p-2 shadow-[0_2px_8px_rgb(22_32_44_/_0.12)]">
        <label htmlFor={id} className="sr-only">Describe the job and the address</label>
        <textarea
          id={id}
          name="prompt"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              form.current?.requestSubmit();
            }
          }}
          rows={4}
          maxLength={500}
          placeholder="10 by 12 shed in the back left corner at 1518 Fayetteville St"
          className="min-h-32 w-full sm:min-h-24 resize-none bg-transparent px-3 py-2.5 text-[17px] leading-snug text-ink outline-none! placeholder:text-ink-3"
        />
        <button type="submit" className="press font-display h-12 w-full rounded-lg bg-brand text-[22px] font-semibold text-white transition-colors hover:bg-brand-deep">
          Check this job
        </button>
      </form>
    </Staked>
  );
}
