"use client";

import { useRef, useState } from "react";

const EXAMPLES = ["10 by 12 shed in the back left corner at 1518 Fayetteville St", "6 foot privacy fence around the backyard at 1518 Fayetteville St"];

/**
 * The landing page's one box, like a prompt: describe the job. It goes to /start, which signs the
 * contractor up (or straight into the app if they're signed in) and sends it as their first message.
 */
export function StartForm({ id = "start-prompt" }: { id?: string }) {
  const [text, setText] = useState("");
  const form = useRef<HTMLFormElement>(null);
  return (
    <div className="w-full max-w-2xl">
      <form ref={form} action="/start" method="get" className="flex w-full items-end gap-2 rounded-2xl bg-surface p-2 shadow-[0_12px_40px_rgb(0_0_0_/_0.25)] focus-within:ring-2 focus-within:ring-brand">
        <label htmlFor={id} className="sr-only">Describe the job</label>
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
          rows={2}
          maxLength={500}
          placeholder="What permit do you need? Like a 10 by 12 shed at 1518 Fayetteville St"
          className="min-h-14 flex-1 resize-none bg-transparent px-3 py-3 text-[16px] text-ink outline-none placeholder:text-ink-3"
        />
        <button type="submit" aria-label="Start" className="press grid size-12 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-brand-deep">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </form>
      <div className="mt-4 flex flex-col items-start gap-1 text-[15px]">
        <span className="text-sm text-rail-ink">Or try one</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => setText(ex)}
            className="min-h-9 text-left text-white underline decoration-rail-ink underline-offset-4 transition-colors hover:decoration-white"
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
