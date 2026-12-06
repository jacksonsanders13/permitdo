"use client";

import { useSyncExternalStore } from "react";

/**
 * "Read replies aloud", kept per browser. Read with useSyncExternalStore so the first render matches
 * the server (off) and the stored value takes over right after hydration, with no mismatch.
 */
const KEY = "permitdo:voice";
const listeners = new Set<() => void>();

function read() {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function setVoicePref(on: boolean) {
  if (!on) window.speechSynthesis?.cancel();
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // private mode: nothing to keep
  }
  listeners.forEach((cb) => cb());
}

export function useVoicePref() {
  return useSyncExternalStore(subscribe, read, () => false);
}
