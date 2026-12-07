"use client";

import { useEffect, useState } from "react";
import { checkAiStatus, getTesterCode, saveTesterCode, type AiStatus } from "@/lib/feedback";

// The tester code button: in the sidebar on computers ("sidebar") and in the phone top bar ("bar").
// It only appears on the test website, where the AI needs a tester code.
export default function TesterCode({ variant }: { variant: "sidebar" | "bar" }) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    checkAiStatus().then((s) => {
      if (active) setStatus(s);
    });
    return () => {
      active = false;
    };
  }, []);

  // Close with the Escape key.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!status || !status.configured || !status.needsCode) return null;
  const accepted = status.codeOk;

  function openBox() {
    setDraft(getTesterCode());
    setMessage(null);
    setOpen(true);
  }

  async function save() {
    if (!draft.trim()) {
      setMessage({ ok: false, text: "Type your tester code first." });
      return;
    }
    saveTesterCode(draft);
    setChecking(true);
    const s = await checkAiStatus();
    setChecking(false);
    if (s.codeOk) {
      setMessage({ ok: true, text: "Code accepted. Turning on the AI coach..." });
      // Reload so every page picks up the AI right away.
      setTimeout(() => window.location.reload(), 1200);
    } else {
      setStatus(s);
      setMessage({ ok: false, text: "That code didn't work. Check the spelling and try again." });
    }
  }

  const button =
    variant === "sidebar" ? (
      <button
        type="button"
        onClick={openBox}
        className={
          accepted
            ? "mt-6 w-full rounded-lg border border-slate-700 px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/5 hover:text-white"
            : "mt-6 w-full rounded-lg bg-indigo-500 px-3 py-2 text-left text-sm font-medium text-white hover:bg-indigo-400"
        }
      >
        {accepted ? "✓ Tester code is on" : "🔑 Enter Tester Code"}
      </button>
    ) : (
      <button
        type="button"
        onClick={openBox}
        className={
          accepted
            ? "shrink-0 rounded-lg border border-slate-600 px-2.5 py-1.5 text-sm text-slate-300"
            : "shrink-0 rounded-lg bg-indigo-500 px-2.5 py-1.5 text-sm font-medium text-white"
        }
      >
        {accepted ? "✓ Code" : "🔑 Code"}
      </button>
    );

  return (
    <>
      {button}
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tester code"
            className="w-full max-w-sm rounded-xl bg-white p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-1 text-lg font-semibold text-slate-900">Tester code</h2>
            <p className="mb-4 text-sm text-slate-600">
              {accepted
                ? "Your tester code is working. The AI coach, AI-written questions and the AI resume reader are on."
                : "If you were given a tester code, type it here to turn on the AI coach, AI-written questions and the AI resume reader."}
            </p>
            <input
              type="text"
              aria-label="Tester code"
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              className="mb-3 w-full rounded-lg border border-slate-300 bg-white p-2 uppercase text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              placeholder="Your code"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void save();
              }}
            />
            {message && <p className={`mb-3 text-sm ${message.ok ? "text-teal-800" : "text-red-700"}`}>{message.text}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={checking}
                onClick={() => void save()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {checking ? "Checking..." : "Save Code"}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
