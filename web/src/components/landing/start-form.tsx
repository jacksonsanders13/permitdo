"use client";

import { useRef, useState } from "react";

const EXAMPLES = ["10 by 12 shed in the back left corner at 1518 Fayetteville St", "6 foot privacy fence around the backyard at 1518 Fayetteville St"];

/**
 * The landing page's one box, like a prompt: describe the job. It goes to /start, which signs the
 * contractor up (or straight into the app if they're signed in) and sends it as their first message.
 */
export function StartForm({ id = "start-prompt", onSky = false }: { id?: string; onSky?: boolean }) {
  const [text, setText] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="w-full max-w-2xl">
      <form
        ref={form}
        action="/start"
        method="get"
        className="flex w-full items-end gap-2 rounded-xl border border-rule bg-surface p-2 shadow-[0_1px_2px_rgb(0_0_0_/_0.05)] transition-[border-color] focus-within:border-ink"
      >
        <label htmlFor={id} className="sr-only">Describe the job</label>
        <textarea
          ref={box}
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
          placeholder="The job and the address"
          className="min-h-14 flex-1 resize-none bg-transparent px-3 py-3 text-[16px] text-ink outline-none placeholder:text-ink-3"
        />
        <button type="submit" className="press h-11 shrink-0 rounded-lg bg-ink px-5 text-[15px] font-semibold text-white transition-colors hover:bg-rail-active">
          Start
        </button>
      </form>
      <div className="mt-4 flex flex-col items-start gap-1 text-[15px]">
        <span className={onSky ? "text-sm text-sky-ink" : "text-sm text-ink-2"}>Or try one</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setText(ex);
              box.current?.focus();
            }}
            className={
              onSky
                ? "min-h-9 text-left text-white underline decoration-sky-rule underline-offset-4 transition-colors hover:decoration-white"
                : "min-h-9 text-left text-ink underline decoration-rule underline-offset-4 transition-colors hover:decoration-ink"
            }
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
