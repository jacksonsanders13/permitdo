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

/** Push to talk: start() listens until the speaker pauses, then onFinal gets the words. */
export function useListener(onFinal: (text: string) => void) {
  const rec = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onFinal);
  useEffect(() => {
    cb.current = onFinal;
  }, [onFinal]);

  const stop = useCallback(() => rec.current?.stop(), []);
  const start = useCallback(() => {
    const C = ctor();
    if (!C) return;
    window.speechSynthesis?.cancel(); // don't let it hear itself
    const r = new C();
    r.lang = "en-US";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let finalText = "";
    r.onresult = (e) => {
      let live = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else live += res[0].transcript;
      }
      setInterim(finalText + live);
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Microphone access is off. Allow it in your browser settings, or type instead." : e.error === "no-speech" ? "Didn't hear anything. Tap the mic and try again." : "Couldn't hear that. Try again or type it.");
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
      rec.current = null;
      if (finalText.trim()) cb.current(finalText.trim());
    };
    setError(null);
    setInterim("");
    rec.current = r;
    setListening(true);
    r.start();
  }, []);
  useEffect(() => () => rec.current?.abort(), []);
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
