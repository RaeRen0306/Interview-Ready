"use client";

import { useEffect, useRef, useState } from "react";
import { createListener, speak, stopSpeaking, useVoiceSupport, type Listener } from "@/lib/voice";

// Shown on the setup page when voice mode is turned on: what's needed, plus a quick test.
export default function MicCheck() {
  const support = useVoiceSupport();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listener = useRef<Listener | null>(null);

  useEffect(
    () => () => {
      listener.current?.stop();
      stopSpeaking();
    },
    [],
  );

  function toggleTest() {
    if (listening) {
      listener.current?.stop();
      return;
    }
    stopSpeaking();
    setError(null);
    setHeard("");
    if (!listener.current) {
      listener.current = createListener({
        onFinal: (text) => setHeard((h) => (h ? `${h} ${text}` : text)),
        onInterim: setInterim,
        onError: setError,
        onListeningChange: setListening,
      });
    }
    listener.current?.start();
  }

  return (
    <div className="rounded-lg border border-indigo-200 bg-white p-4 text-sm text-slate-700">
      <p className="mb-2 font-semibold text-slate-900">Before you start: check your microphone and sound</p>
      <ul className="mb-4 list-inside list-disc space-y-1">
        <li>Turn your sound up so you can hear the questions.</li>
        <li>Make sure your microphone is plugged in and turned on (laptops have one built in).</li>
        <li>
          The first time, your browser asks to use the microphone. Click <span className="font-semibold">Allow</span>.
        </li>
      </ul>

      {!support.listen && (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-900">
          This browser can&apos;t turn speech into text. Use Microsoft Edge or Google Chrome to answer out loud. You can still
          hear the questions and type your answers here.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {support.speak && (
          <button
            type="button"
            onClick={() => speak("Tell me about yourself.")}
            className="rounded-lg border border-indigo-300 bg-white px-4 py-2 font-medium text-indigo-700 hover:bg-indigo-50"
          >
            🔊 Test My Sound
          </button>
        )}
        {support.listen && (
          <button
            type="button"
            onClick={toggleTest}
            className={
              listening
                ? "rounded-lg bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700"
                : "rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
            }
          >
            {listening ? "■ Stop Test" : "🎤 Test My Microphone"}
          </button>
        )}
      </div>

      {listening && <p className="mt-3 font-medium text-red-700">Listening... say something, like &quot;Testing, one, two, three.&quot;</p>}
      {(heard || interim) && (
        <p className="mt-3 rounded-lg bg-teal-50 p-3 text-teal-900">
          We heard: {heard} <span className="italic text-slate-500">{interim}</span>
        </p>
      )}
      {heard && !listening && <p className="mt-2 text-teal-800">Your microphone works. You&apos;re all set.</p>}
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}

      {support.listen && (
        <p className="mt-4 text-xs text-slate-500">
          Your browser turns your speech into text using its own online service (Microsoft for Edge, Google for Chrome).
        </p>
      )}
    </div>
  );
}
