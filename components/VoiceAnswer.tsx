"use client";

import { useEffect, useRef, useState } from "react";
import { createListener, speak, stopSpeaking, useVoiceSupport, type Listener } from "@/lib/voice";

interface Props {
  questionText: string;
  // Read the question out loud as soon as it appears.
  autoRead: boolean;
  // Turn the microphone on by itself once the question has been read
  // (the person was answering out loud on the last question).
  autoListen?: boolean;
  // Tells the page when the person taps Start (true) or Stop (false).
  onAnsweringChoice?: (answering: boolean) => void;
  // Adds spoken words to the answer box.
  onAppend: (text: string) => void;
}

// Voice controls shown above the answer box. Give it key={question number} so each question starts fresh.
export default function VoiceAnswer({ questionText, autoRead, autoListen = false, onAnsweringChoice, onAppend }: Props) {
  const support = useVoiceSupport();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listener = useRef<Listener | null>(null);
  const append = useRef(onAppend);
  // While the mic is being turned on by itself, a refusal (phones often require a tap) is not shown as an error.
  const automatic = useRef(false);

  useEffect(() => {
    append.current = onAppend;
  });

  function startListening() {
    stopSpeaking();
    setError(null);
    if (!listener.current) {
      listener.current = createListener({
        onFinal: (text) => {
          automatic.current = false; // words came through, so the mic really is on
          append.current(text);
        },
        onInterim: (text) => {
          if (text) automatic.current = false;
          setInterim(text);
        },
        onError: (message) => {
          if (automatic.current) {
            automatic.current = false;
            return;
          }
          setError(message);
        },
        onListeningChange: setListening,
      });
    }
    listener.current?.start();
  }
  const startRef = useRef(startListening);
  // Read through a ref so tapping Start partway through doesn't re-read the question.
  const autoListenRef = useRef(autoListen);
  useEffect(() => {
    startRef.current = startListening;
    autoListenRef.current = autoListen;
  });

  // Read the question when it appears, then turn the mic back on if the person was answering out loud.
  // Stop talking when moving on.
  useEffect(() => {
    let gone = false;
    const listenNow = () => {
      if (gone || !autoListenRef.current || !support.listen) return;
      automatic.current = true;
      startRef.current();
    };
    if (autoRead && support.speak) speak(questionText, listenNow);
    else listenNow();
    return () => {
      gone = true;
      stopSpeaking();
    };
  }, [questionText, autoRead, support.speak, support.listen]);

  // Stop listening when leaving this question.
  useEffect(() => () => listener.current?.stop(), []);

  function toggleListening() {
    automatic.current = false;
    if (listening) {
      listener.current?.stop();
      onAnsweringChoice?.(false);
      return;
    }
    onAnsweringChoice?.(true);
    startListening();
  }

  return (
    <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4 print:hidden">
      <div className="flex flex-wrap items-center gap-3">
        {support.listen ? (
          <button
            type="button"
            onClick={toggleListening}
            className={
              listening
                ? "rounded-lg bg-red-600 px-5 py-3 font-medium text-white hover:bg-red-700"
                : "rounded-lg bg-indigo-600 px-5 py-3 font-medium text-white hover:bg-indigo-700"
            }
          >
            {listening ? "■ Stop Answering" : "🎤 Start Answering"}
          </button>
        ) : null}
        {support.speak && (
          <button
            type="button"
            onClick={() => speak(questionText)}
            className="rounded-lg border border-indigo-300 bg-white px-4 py-3 font-medium text-indigo-700 hover:bg-indigo-100"
          >
            🔊 Read Question Again
          </button>
        )}
        {listening && (
          <span className="flex items-center gap-2 text-sm font-medium text-red-700">
            <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" />
            Listening... speak your answer, then tap Stop.
          </span>
        )}
      </div>

      {interim && <p className="mt-3 text-sm italic text-slate-500">{interim}</p>}
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {support.listen ? (
        <p className="mt-3 text-xs text-indigo-900">
          Make sure your microphone is on. The first time, your browser asks to use it: click Allow. Your words appear in the
          answer box below, and you can fix them by typing.
        </p>
      ) : (
        <p className="mt-3 text-sm text-indigo-900">
          Answering out loud works in Microsoft Edge or Google Chrome. In this browser you can still hear the questions and
          type your answers.
        </p>
      )}
    </div>
  );
}
