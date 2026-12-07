"use client";

import { useEffect, useState } from "react";
import { checkAiStatus, getTesterCode, saveTesterCode, type AiStatus } from "@/lib/feedback";

const card = "rounded-xl border border-slate-200 bg-white p-6 shadow-sm";

export default function SettingsView() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [codeDraft, setCodeDraft] = useState("");
  const [codeMessage, setCodeMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setCodeDraft(getTesterCode());
    checkAiStatus().then((s) => {
      if (active) setStatus(s);
    });
    return () => {
      active = false;
    };
  }, []);

  const aiReady = status === null ? null : status.configured && status.codeOk;
  const needsCode = Boolean(status?.configured && status.needsCode);

  async function recheck() {
    setChecking(true);
    setStatus(await checkAiStatus());
    setChecking(false);
  }

  async function saveCode() {
    saveTesterCode(codeDraft);
    setChecking(true);
    const s = await checkAiStatus();
    setStatus(s);
    setChecking(false);
    if (!codeDraft.trim()) setCodeMessage(null);
    else if (s.codeOk) setCodeMessage({ ok: true, text: "Code accepted. The AI coach is turned on for you." });
    else setCodeMessage({ ok: false, text: "That code didn't work. Check the spelling and try again." });
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-2 text-3xl font-bold text-slate-900">Settings</h1>
      <p className="mb-8 text-slate-600">Set up the AI coach and see how your information is handled.</p>

      <section className={`${card} mb-6`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">AI Coach</h2>
          {aiReady === null ? (
            <span className="text-sm text-slate-500">Checking...</span>
          ) : aiReady ? (
            <span className="rounded-full bg-teal-100 px-3 py-1 text-sm font-semibold text-teal-800">✓ Connected</span>
          ) : needsCode ? (
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-800">Needs tester code</span>
          ) : (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">Not set up yet</span>
          )}
        </div>

        <p className="mb-4 text-slate-700">
          The AI coach scores your practice answers, explains what worked and what to improve, and writes a stronger
          version you can save. It can also write questions for your exact job and read your resume.
        </p>

        {needsCode && (
          <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
            <h3 className="mb-1 font-semibold text-slate-900">Tester code</h3>
            <p className="mb-3 text-sm text-slate-700">
              If you were given a tester code, type it here to turn on the AI coach, AI-written questions and the AI
              resume reader.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                aria-label="Tester code"
                className="w-56 rounded-lg border border-slate-300 bg-white p-2 uppercase text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                placeholder="Your code"
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void saveCode();
                }}
              />
              <button
                type="button"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                disabled={checking}
                onClick={() => void saveCode()}
              >
                Save Code
              </button>
            </div>
            {codeMessage && (
              <p className={`mt-2 text-sm ${codeMessage.ok ? "text-teal-800" : "text-red-700"}`}>{codeMessage.text}</p>
            )}
          </div>
        )}

        {status !== null && !status.configured && (
          <>
            <h3 className="mb-2 font-semibold text-slate-900">How to set it up</h3>
            <ol className="mb-4 list-inside list-decimal space-y-2 text-slate-700">
              <li>Sign up for a developer account at platform.claude.com.</li>
              <li>Add a small amount of credit (about $5 is plenty to start).</li>
              <li>Create an API key and copy it. Treat it like a password: never share it or paste it into a chat.</li>
              <li>
                In VS Code, create a new file named <code className="rounded bg-slate-100 px-1">.env.local</code> in the
                Interview-Ready folder (right-click an empty spot in the file list, choose New File). Type{" "}
                <code className="rounded bg-slate-100 px-1">ANTHROPIC_API_KEY=</code> and paste the key right after the
                = sign, all on one line. Save with Ctrl + S.
              </li>
              <li>
                Restart the app: click in the terminal, press Ctrl + C, then run{" "}
                <code className="rounded bg-slate-100 px-1">npm.cmd run dev</code>.
              </li>
            </ol>
            <p className="mb-4 text-sm text-slate-500">
              The key stays in that file on this computer. It is never uploaded to GitHub.
            </p>
          </>
        )}

        <button
          type="button"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          disabled={checking}
          onClick={recheck}
        >
          {checking ? "Checking..." : "Check Again"}
        </button>
      </section>

      <section className={card}>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Your information</h2>
        <ul className="list-inside list-disc space-y-2 text-slate-700">
          <li>Your answers, resume, Playbook and progress are saved only in this browser, on this device.</li>
          <li>
            When you use an AI feature, only what that feature needs is sent to the AI service (Anthropic, the company
            that makes Claude):
            <ul className="ml-6 mt-1 list-[circle] space-y-1">
              <li>
                <span className="font-medium">Get AI Feedback:</span> the question and your answer.
              </li>
              <li>
                <span className="font-medium">AI-written questions:</span> the job title, company and level you enter.
              </li>
              <li>
                <span className="font-medium">AI resume reader:</span> your resume, plus the job posting if you paste one.
              </li>
            </ul>
          </li>
          <li>
            In <span className="font-medium">Voice mode</span>, your browser turns your speech into text using its own
            online service (Microsoft for Edge, Google for Chrome).
          </li>
          <li>With the AI turned off, nothing leaves this device. Nothing is ever shared with anyone else.</li>
        </ul>
      </section>
    </div>
  );
}
