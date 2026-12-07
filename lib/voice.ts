// Voice mode: the computer reads questions out loud, and turns spoken answers into text.
// Uses what's built into Microsoft Edge and Google Chrome. No extra cost.

import { useSyncExternalStore } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */

function recognitionCtor(): any {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function supportSnapshot() {
  return `${canSpeak() ? 1 : 0}${recognitionCtor() ? 1 : 0}`;
}

function noop() {
  return () => {};
}

// What this browser can do: speak = read out loud, listen = turn speech into text.
// (Unknown while the page is first loading, so both start as false.)
export function useVoiceSupport() {
  const snap = useSyncExternalStore(noop, supportSnapshot, () => "00");
  return { speak: snap[0] === "1", listen: snap[1] === "1" };
}

// ---------- Reading out loud ----------

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("en"));
  const preferred = [/natural/i, /aria|jenny|guy|davis|ava|andrew/i, /google us english/i];
  for (const pattern of preferred) {
    const match = voices.find((v) => pattern.test(v.name) && v.lang.toLowerCase().startsWith("en-us"));
    if (match) return match;
  }
  return voices.find((v) => v.lang === "en-US") ?? voices[0] ?? null;
}

// onDone runs when it finishes reading (not when it is cut off).
export function speak(text: string, onDone?: () => void) {
  if (!canSpeak() || !text.trim()) {
    onDone?.();
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const say = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "en-US";
    utterance.rate = 0.95;
    if (onDone) utterance.onend = () => onDone();
    synth.speak(utterance);
  };
  // Some browsers load their voices a moment after the page opens.
  if (synth.getVoices().length > 0) {
    say();
    return;
  }
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    synth.removeEventListener("voiceschanged", go);
    say();
  };
  synth.addEventListener("voiceschanged", go);
  setTimeout(go, 800);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

// ---------- Listening ----------

export function micErrorMessage(code: string) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Your browser is blocking the microphone. Click the lock or microphone icon at the left end of the web address bar, set Microphone to Allow, then try again.";
    case "audio-capture":
      return "No microphone was found. Make sure your microphone is plugged in and turned on, then try again.";
    case "network":
      return "Voice answers need an internet connection. Check your connection and try again, or type your answer.";
    default:
      return "The microphone stopped working. Try again, or type your answer.";
  }
}

export interface Listener {
  start(): void;
  stop(): void;
}

interface ListenerHandlers {
  onFinal(text: string): void; // a finished piece of speech, ready to add to the answer
  onInterim(text: string): void; // words still being worked out (shown in gray)
  onError(message: string): void;
  onListeningChange(listening: boolean): void;
}

// Keeps listening until stop() is called, even through pauses.
export function createListener(handlers: ListenerHandlers): Listener | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  let wanted = false;
  let restarts = 0;
  let rec: any = null;

  const begin = () => {
    rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text: string = result[0]?.transcript ?? "";
        if (result.isFinal) {
          if (text.trim()) handlers.onFinal(text.trim());
        } else {
          interim += text;
        }
      }
      handlers.onInterim(interim.trim());
    };
    rec.onerror = (event: any) => {
      // A pause with no speech isn't a problem; keep listening.
      if (event.error === "no-speech" || event.error === "aborted") return;
      wanted = false;
      handlers.onError(micErrorMessage(event.error));
    };
    rec.onend = () => {
      handlers.onInterim("");
      // The browser stops by itself after a long pause. Start again unless the person clicked Stop.
      if (wanted && restarts < 60) {
        restarts += 1;
        try {
          begin();
          return;
        } catch {
          wanted = false;
        }
      }
      wanted = false;
      handlers.onListeningChange(false);
    };
    rec.start();
  };

  return {
    start() {
      if (wanted) return;
      wanted = true;
      restarts = 0;
      try {
        begin();
        handlers.onListeningChange(true);
      } catch {
        wanted = false;
        handlers.onError(micErrorMessage("start"));
        handlers.onListeningChange(false);
      }
    },
    stop() {
      wanted = false;
      try {
        rec?.stop();
      } catch {
        // Already stopped.
      }
    },
  };
}
