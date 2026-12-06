"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SitePlan } from "@/components/site-plan";
import { PreviewViewer } from "@/components/preview-viewer";
import { speak, useCanListen, useListener } from "@/components/speech";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/lib/nc/engine";
import { sendPermitMessage, unlockRequest } from "./actions";

const VOICE_KEY = "permitdo:voice";
const voicePref = () => {
  try {
    return localStorage.getItem(VOICE_KEY) === "on";
  } catch {
    return false;
  }
};

function Mic({ on }: { on: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {on ? <rect x="7" y="7" width="10" height="10" rx="2" /> : <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
    </svg>
  );
}

function Ready({ id, paid, priceLabel, version }: { id: string; paid: boolean; priceLabel: string; version: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl bg-ground p-4">
      <div className="flex flex-wrap items-center gap-3">
        {paid ? (
          <a href={`/permits/${id}/pdf`} className="press inline-flex h-11 items-center rounded-lg bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-deep">Download the permit package</a>
        ) : (
          <>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setMsg(null);
                  const r = await unlockRequest(id);
                  if (!r.ok) setMsg(r.message);
                  else window.location.href = r.url;
                })
              }
            >
              {pending ? "Opening…" : "Download the permit package"}
            </Button>
            <span className="text-sm text-ink-2">{priceLabel}</span>
          </>
        )}
      </div>
      {msg ? <p role="alert" className="text-sm text-fail-ink">{msg}</p> : null}
      <details>
        <summary className="cursor-pointer text-sm font-medium text-brand-deep">See the preview</summary>
        <div className="mt-3">
          <PreviewViewer src={`/permits/${id}/preview`} version={version} />
        </div>
      </details>
    </div>
  );
}

function Bubble({ m, onChoice, ready }: { m: ChatMessage; onChoice: (t: string) => void; ready: React.ReactNode }) {
  if (m.role === "user") {
    return <div className="ml-auto max-w-[85%] rounded-2xl bg-ink px-4 py-2.5 text-[15px] text-white">{m.text}</div>;
  }
  const c = m.card;
  return (
    <div className="max-w-full">
      <p className="text-[15px] leading-relaxed text-ink">{m.text}</p>
      {c?.kind === "lot" ? (
        <div className="mt-3 rounded-xl bg-surface p-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {c.facts.map((f) => (
              <div key={f.label} className="contents">
                <dt className="text-ink-2">{f.label}</dt>
                <dd className="text-ink">{f.value}</dd>
              </div>
            ))}
          </dl>
          {c.notes.length ? <ul className="mt-3 flex flex-col gap-1 text-sm text-eng-ink">{c.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
        </div>
      ) : null}
      {c?.kind === "plan" ? (
        <div className="mt-3 grid gap-4 rounded-xl bg-surface p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <SitePlan model={c.model} className="h-auto w-full rounded-lg" />
          <div className="flex flex-col gap-3 text-sm">
            {c.summary.length ? <ul className="flex flex-col gap-1 text-ink">{c.summary.map((s) => <li key={s}>{s}</li>)}</ul> : null}
            <ul className="flex flex-col gap-1.5">
              {c.findings.map((f, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", f.level === "pass" ? "bg-pass" : f.level === "fail" ? "bg-fail" : "bg-eng")} />
                  <span>
                    <span className={f.level === "fail" ? "text-fail-ink" : "text-ink"}>{f.message}</span>
                    <span className="block text-xs text-ink-3">{f.cite}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {c?.kind === "choices" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {c.options.map((o, i) => (
            <Button key={o} intent="secondary" size="sm" onClick={() => onChoice(c.options.length > 2 ? String(i + 1) : o)}>{o}</Button>
          ))}
        </div>
      ) : null}
      {c?.kind === "ready" ? ready : null}
    </div>
  );
}

export function PermitChat({ requestId, messages, paid, priceLabel, version, firstPrompt }: { requestId: string | null; messages: ChatMessage[]; paid: boolean; priceLabel: string; version: string; firstPrompt?: string }) {
  const router = useRouter();
  const canListen = useCanListen();
  const [voice, setVoice] = useState(voicePref);
  const [text, setText] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const spoken = useRef<string | null>(null);
  const sentFirst = useRef(false);

  function send(t: string, via: "said" | "typed") {
    if (!t.trim() || pending) return;
    setError(null);
    setPendingText(t);
    setText("");
    start(async () => {
      const r = await sendPermitMessage({ requestId, text: t, via });
      setPendingText(null);
      if (!r.ok) {
        setError(r.message);
        setText(t);
        return;
      }
      if (!requestId) router.push(`/permits/${r.id}`);
      else router.refresh();
    });
  }

  const listener = useListener((words) => send(words, "said"));

  // the landing page's prompt goes out on its own the first time
  useEffect(() => {
    if (firstPrompt && !requestId && !sentFirst.current) {
      sentFirst.current = true;
      send(firstPrompt, "typed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // read new replies aloud when voice is on
  const last = messages[messages.length - 1];
  const lastId = last?.role === "assistant" ? last.id : null;
  const lastText = last?.role === "assistant" ? last.text : null;
  useEffect(() => {
    if (voice && lastId && lastText && spoken.current !== lastId) {
      spoken.current = lastId;
      void speak(lastText);
    }
  }, [voice, lastId, lastText]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pendingText]);

  function toggleVoice() {
    const next = !voice;
    setVoice(next);
    if (!next) window.speechSynthesis?.cancel();
    try {
      localStorage.setItem(VOICE_KEY, next ? "on" : "off");
    } catch {
      // private mode: works for this visit
    }
  }

  const empty = !messages.length && !pendingText;
  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col">
      <div className="flex-1">
        {empty ? (
          <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-2 text-center">
            <h1 className="display text-[32px] sm:text-[40px]">What permit do you need?</h1>
            <p className="max-w-md text-ink-2">Say the address and the job, like &quot;10 by 12 shed at 1518 Fayetteville St&quot; or &quot;6 foot privacy fence around the backyard at 2205 Oak St&quot;</p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-[860px] flex-col gap-5 pb-6">
            {messages.map((m) => (
              <Bubble key={m.id} m={m} onChoice={(t) => send(t, "typed")} ready={requestId ? <Ready id={requestId} paid={paid} priceLabel={priceLabel} version={version} /> : null} />
            ))}
            {pendingText ? (
              <>
                <div className="ml-auto max-w-[85%] rounded-2xl bg-ink px-4 py-2.5 text-[15px] text-white">{pendingText}</div>
                <p className="text-sm text-ink-2">Checking the lot and the rules…</p>
              </>
            ) : null}
            <div ref={end} />
          </div>
        )}
      </div>

      {/* composer */}
      <div className="sticky bottom-0 -mx-4 bg-ground px-4 pt-3 pb-4 sm:-mx-8 sm:px-8">
        <form
          className="mx-auto flex max-w-[860px] items-end gap-2 rounded-xl border border-line-strong bg-surface p-2 shadow-[0_1px_2px_rgb(0_0_0_/_0.05)] transition-[border-color] focus-within:border-ink"
          onSubmit={(e) => {
            e.preventDefault();
            send(text, "typed");
          }}
        >
          <textarea
            value={listener.listening ? listener.interim || "Listening…" : text}
            onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text, "typed");
              }
            }}
            rows={1}
            placeholder="Describe the job, or tap the mic"
            aria-label="Message"
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-[15px] text-ink outline-none! placeholder:text-ink-3"
            disabled={pending || listener.listening}
          />
          {canListen ? (
            <button
              type="button"
              onClick={listener.listening ? listener.stop : listener.start}
              disabled={pending}
              aria-label={listener.listening ? "Stop listening" : "Talk"}
              className={cn("press grid size-11 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-60", listener.listening ? "bg-fail text-white" : "text-ink-2 hover:bg-ground hover:text-ink")}
            >
              <Mic on={listener.listening} />
            </button>
          ) : null}
          <Button type="submit" disabled={pending || !text.trim()} className="h-11 shrink-0">Send</Button>
        </form>
        <div className="mx-auto mt-2 flex max-w-[860px] items-center justify-between text-xs text-ink-2">
          <span className={error || listener.error ? "text-fail-ink" : undefined}>{error ?? listener.error ?? ""}</span>
          <button type="button" onClick={toggleVoice} aria-pressed={voice} className="underline underline-offset-2">{voice ? "Reading replies aloud" : "Read replies aloud"}</button>
        </div>
      </div>
    </div>
  );
}
