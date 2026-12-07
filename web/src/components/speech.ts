"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/*
 * The phone's own speech recognition and voice (Web Speech API). Free, nothing leaves the browser
 * except what the browser's own engine sends. Chrome and Safari support recognition; where it's
 * missing, the page falls back to typing.
 */
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecognitionCtor = new () => Recognition;

const ctor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const noop = () => () => {};
/** Whether this browser can listen, read without a setState-in-effect (it never changes at runtime). */
export const useCanListen = () => useSyncExternalStore(noop, () => !!ctor(), () => false);

const join = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(" ");

/** Tap to talk, tap again to stop: start() listens until stop(), then onFinal gets the words. */
export function useListener(onFinal: (text: string) => void) {
  const rec = useRef<Recognition | null>(null);
  const starting = useRef(false);
  const stopping = useRef(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onFinal);
  useEffect(() => {
    cb.current = onFinal;
  }, [onFinal]);

  const stop = useCallback(() => {
    stopping.current = true;
    rec.current?.stop();
  }, []);
  const start = useCallback(async () => {
    const C = ctor();
    if (!C || starting.current || rec.current) return;
    starting.current = true;
    setError(null);
    // Ask for the mic first, so the browser shows its usual "Allow microphone" pop-up. Once someone
    // has blocked it, browsers don't ask again; they have to turn it back on from the address bar.
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (e) {
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "The microphone is blocked for this site. Click the icon at the left of the address bar, allow the microphone, then try again. Or type instead."
            : name === "NotFoundError"
              ? "No microphone found. Type instead."
              : "Couldn't use the microphone. Type instead.",
        );
        return;
      } finally {
        starting.current = false;
      }
    }
    starting.current = false;
    window.speechSynthesis?.cancel(); // don't let it hear itself
    stopping.current = false;
    let kept = ""; // words from earlier sessions, when the browser ends one on its own

    // Browsers end a recognition session after a pause (or a minute or so). Until the person taps
    // stop, start a fresh one and keep the words heard so far.
    const listen = () => {
      const r = new C();
      r.lang = "en-US";
      r.interimResults = true;
      r.continuous = true;
      r.maxAlternatives = 1;
      let heard = "";
      r.onresult = (e) => {
        // the results list holds everything this session heard, so rebuild it rather than append
        let finals = "";
        let live = "";
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finals += res[0].transcript;
          else live += res[0].transcript;
        }
        heard = finals;
        setInterim(join(kept, finals + live));
      };
      r.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return; // a quiet stretch; keep going
        stopping.current = true;
        setError(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? "The microphone is blocked for this site. Click the icon at the left of the address bar, allow the microphone, then try again. Or type instead."
            : "Couldn't hear that. Try again or type it.",
        );
      };
      r.onend = () => {
        kept = join(kept, heard);
        if (!stopping.current) {
          try {
            listen();
            return;
          } catch {
            // couldn't restart; finish with what was heard
          }
        }
        setListening(false);
        setInterim("");
        rec.current = null;
        if (kept.trim()) cb.current(kept.trim());
      };
      rec.current = r;
      r.start();
    };

    setInterim("");
    setListening(true);
    listen();
  }, []);
  useEffect(
    () => () => {
      stopping.current = true;
      rec.current?.abort();
    },
    [],
  );
  return { listening, interim, error, start, stop };
}

/**
 * Says something with the phone's voice. Returns when it's finished, or right away if it can't speak.
 * Some browsers never fire "end" (no voice installed, a backgrounded tab), so it also gives up after
 * about as long as the sentence should take: the conversation never waits on the voice.
 */
export function speak(text: string): Promise<void> {
  return new Promise((resolve) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") return resolve();
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, Math.min(8000, 1200 + text.length * 70));
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 1.02;
    u.onend = finish;
    u.onerror = finish;
    synth.speak(u);
  });
}
