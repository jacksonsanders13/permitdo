"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { answerQuestion, unlockFill } from "../actions";
import { PreviewViewer } from "./preview-viewer";
import { speak, useCanListen, useListener } from "./speech";

export interface ChatProps {
  fillId: string;
  current: { id: string; prompt: string; optional: boolean } | null;
  answered: { id: string; prompt: string; value: string | null; source: string }[];
  progress: { done: number; total: number };
  paid: boolean;
  priceLabel: string;
  previewVersion: string;
  justPaid: boolean;
}

const VOICE_KEY = "permitdo:voice";
const readVoicePref = () => {
  try {
    return localStorage.getItem(VOICE_KEY) !== "off";
  } catch {
    return true;
  }
};

function Mic({ on }: { on: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {on ? <rect x="7" y="7" width="10" height="10" rx="2" /> : <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
    </svg>
  );
}

export function FillChat(p: ChatProps) {
  const router = useRouter();
  const canListen = useCanListen();
  const [voice, setVoice] = useState(readVoicePref);
  const [text, setText] = useState("");
  const [heard, setHeard] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [pending, start] = useTransition();
  const [unlockMsg, setUnlockMsg] = useState<string | null>(null);
  const spokenFor = useRef<string | null>(null);
  // One line of speech at a time: a read-back always finishes before the next question starts.
  const speechQueue = useRef<Promise<void>>(Promise.resolve());
  const say = (line: string) => (speechQueue.current = speechQueue.current.then(() => speak(line)));

  function submit(questionId: string, raw: string, via: "said" | "typed") {
    if (!raw.trim()) return;
    setProblem(null);
    start(async () => {
      const r = await answerQuestion({ fillId: p.fillId, questionId, raw, via });
      if (!r.ok) {
        setProblem(r.message);
        if (voice) say(r.message);
        return;
      }
      setText("");
      setEditing(null);
      setHeard(r.readBack ? `Got it: ${r.readBack}` : "Skipped. You can fill that in later.");
      // Show the next question straight away; the read-back (so a misheard digit gets caught) plays
      // first, and the next question is spoken after it.
      if (voice) say(r.readBack ? `Got it, ${r.readBack}.` : "Skipped.");
      router.refresh();
    });
  }

  const listener = useListener((words) => {
    if (p.current) submit(p.current.id, words, "said");
  });

  // Ask each new question out loud once, when voice is on.
  const currentId = p.current?.id ?? null;
  const currentPrompt = p.current?.prompt ?? null;
  useEffect(() => {
    if (!voice || !currentId || !currentPrompt || spokenFor.current === currentId) return;
    spokenFor.current = currentId;
    speechQueue.current = speechQueue.current.then(() => speak(currentPrompt));
  }, [voice, currentId, currentPrompt]);

  function toggleVoice() {
    const next = !voice;
    setVoice(next);
    if (!next) window.speechSynthesis?.cancel();
    try {
      localStorage.setItem(VOICE_KEY, next ? "on" : "off");
    } catch {
      // private mode: the toggle still works for this visit
    }
  }

  function unlock() {
    setUnlockMsg(null);
    start(async () => {
      const r = await unlockFill(p.fillId);
      if (!r.ok) return setUnlockMsg(r.message);
      window.location.href = r.url; // Stripe checkout, or the PDF download
    });
  }

  const pct = p.progress.total ? Math.round((p.progress.done / p.progress.total) * 100) : 100;

  return (
    <div className="flex flex-col gap-6">
      {/* progress */}
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={p.progress.total} aria-valuenow={p.progress.done} aria-label="Questions answered">
          <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <span className="num text-sm text-ink-2">{p.progress.done} of {p.progress.total}</span>
        <button type="button" onClick={toggleVoice} className="text-sm font-medium text-brand-deep underline underline-offset-2" aria-pressed={voice}>
          {voice ? "Voice on" : "Voice off"}
        </button>
      </div>

      {/* the question */}
      {p.current ? (
        <section className="rounded-2xl bg-surface p-5 sm:p-8" aria-live="polite">
          <h2 className="display text-[26px] leading-tight sm:text-[32px]">{p.current.prompt}</h2>
          {heard ? <p className="mt-2 text-sm text-pass-ink">{heard}</p> : null}
          {problem ? <p role="alert" className="mt-2 text-sm text-fail-ink">{problem}</p> : null}
          {listener.error ? <p role="alert" className="mt-2 text-sm text-fail-ink">{listener.error}</p> : null}

          <div className="mt-6 flex flex-col items-center gap-3">
            {canListen ? (
              <>
                <button
                  type="button"
                  onClick={listener.listening ? listener.stop : listener.start}
                  disabled={pending}
                  className={cn(
                    "press grid size-20 place-items-center rounded-full text-white transition-colors disabled:opacity-60",
                    listener.listening ? "bg-fail" : "bg-brand hover:bg-brand-deep",
                  )}
                  aria-label={listener.listening ? "Stop listening" : "Answer by voice"}
                >
                  <Mic on={listener.listening} />
                </button>
                <p className="min-h-5 text-center text-sm text-ink-2">{listener.listening ? listener.interim || "Listening…" : pending ? "Saving…" : "Tap and answer out loud"}</p>
              </>
            ) : (
              <p className="text-center text-sm text-ink-2">This browser can&apos;t listen, so type your answers. Chrome and Safari can.</p>
            )}
          </div>

          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit(p.current!.id, text, "typed");
            }}
          >
            <Input value={text} onChange={(e) => setText(e.currentTarget.value)} placeholder="Or type it" aria-label="Your answer" autoComplete="off" disabled={pending} />
            <Button type="submit" intent="secondary" disabled={pending || !text.trim()}>Next</Button>
          </form>
          {p.current.optional ? (
            <button type="button" className="mt-3 text-sm text-ink-2 underline underline-offset-2" disabled={pending} onClick={() => submit(p.current!.id, "skip", "typed")}>
              Skip this one
            </button>
          ) : null}
        </section>
      ) : (
        <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5 sm:p-8">
          <div>
            <h2 className="display text-[26px] sm:text-[32px]">{p.paid ? "Your permit is ready" : "All filled in"}</h2>
            <p className="mt-1 text-sm text-ink-2">
              {p.paid ? "Download it, check every page, then sign and file it with the department." : "Check the preview below. Change any answer in the list, and the form updates."}
            </p>
          </div>
          {p.justPaid && !p.paid ? <p className="text-sm text-ink-2">Payment received. It can take a few seconds to show here; reload if the download button doesn&apos;t appear.</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            {p.paid ? (
              <a href={`/fill/${p.fillId}/pdf`} className="press inline-flex h-11 items-center rounded-lg bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-deep">Download PDF</a>
            ) : (
              <>
                <Button onClick={unlock} disabled={pending}>{pending ? "Opening…" : "Download PDF"}</Button>
                <span className="text-sm text-ink-2">{p.priceLabel}</span>
              </>
            )}
          </div>
          {unlockMsg ? <p role="alert" className="text-sm text-fail-ink">{unlockMsg}</p> : null}
        </section>
      )}

      {/* what's been answered, editable */}
      {p.answered.length ? (
        <section className="rounded-2xl bg-surface">
          <h2 className="px-5 pt-5 text-lg font-semibold">Your answers</h2>
          <ul className="divide-y divide-line">
            {p.answered.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 px-5 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm text-ink-2">{a.prompt}</div>
                    <div className={cn("text-[15px]", a.value === null ? "text-ink-3" : "text-ink")}>
                      {a.value ?? "Left blank"}
                      {a.source === "profile" || a.source === "job" ? <span className="ml-2 text-xs text-ink-3">from your {a.source === "job" ? "job" : "company details"}</span> : null}
                    </div>
                  </div>
                  {editing === a.id ? null : (
                    <button
                      type="button"
                      className="shrink-0 text-sm font-medium text-brand-deep underline underline-offset-2 pointer-coarse:min-h-11"
                      onClick={() => {
                        setEditing(a.id);
                        setEditText(a.value ?? "");
                      }}
                    >
                      Change
                    </button>
                  )}
                </div>
                {editing === a.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submit(a.id, editText || "skip", "typed");
                    }}
                  >
                    <Input value={editText} onChange={(e) => setEditText(e.currentTarget.value)} aria-label={`New answer: ${a.prompt}`} autoFocus />
                    <Button type="submit" intent="secondary" disabled={pending}>Save</Button>
                    <Button type="button" intent="quiet" onClick={() => setEditing(null)}>Cancel</Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!p.current ? (
        <section className="rounded-2xl bg-surface p-3 sm:p-5">
          <h2 className="px-2 pb-3 text-lg font-semibold">Preview</h2>
          <PreviewViewer src={`/fill/${p.fillId}/preview`} version={p.previewVersion} />
        </section>
      ) : null}
    </div>
  );
}
