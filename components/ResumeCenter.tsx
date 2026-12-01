"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import InterviewPractice from "./InterviewPractice";
import { readResumeFile } from "@/lib/docx";
import {
  aiReadFor,
  clearAiRead,
  generateResumeQuestions,
  getSavedAiRead,
  getSavedResume,
  getSavedTarget,
  parseResume,
  parseTarget,
  resumeQuestionCount,
  saveAiRead,
  saveResumeText,
  saveTarget,
  subscribeResume,
} from "@/lib/resume";
import { isAiConfigured, requestAiResumeQuestions, requestAiResumeRead } from "@/lib/feedback";
import { QUESTION_COUNTS } from "@/lib/questions";

const primaryBtn =
  "rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryBtn =
  "rounded-lg border border-slate-300 bg-white px-5 py-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-800">{children}</span>;
}

export default function ResumeCenter() {
  // The resume saved in this browser (null while the page is still loading).
  const saved = useSyncExternalStore(subscribeResume, getSavedResume, () => null);
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [count, setCount] = useState(10);
  const [practicing, setPracticing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // AI: is it set up, is it switched on, and is it reading right now.
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [useAi, setUseAi] = useState(true);
  const [aiReading, setAiReading] = useState(false);
  const aiRaw = useSyncExternalStore(subscribeResume, getSavedAiRead, () => "");
  const targetRaw = useSyncExternalStore(subscribeResume, getSavedTarget, () => "");
  const target = useMemo(() => parseTarget(targetRaw), [targetRaw]);

  useEffect(() => {
    isAiConfigured().then(setAiReady);
  }, []);
  const aiOn = aiReady === true && useAi;

  const text = draft ?? saved ?? "";
  const builtIn = useMemo(() => (saved ? parseResume(saved) : null), [saved]);
  const aiParsed = useMemo(() => (saved ? aiReadFor(aiRaw, saved) : null), [aiRaw, saved]);
  // Use the AI's reading when there is one for this resume; otherwise the built-in reader's.
  const parsed = aiOn && aiParsed ? aiParsed : builtIn;
  const readByAi = Boolean(aiOn && aiParsed);
  const unsavedChanges = draft !== null && draft !== (saved ?? "");

  async function onFileChosen(file: File | undefined) {
    if (!file) return;
    setLoadingFile(true);
    setStatus(null);
    try {
      const content = await readResumeFile(file);
      if (!content.trim()) throw new Error("That file appears to be empty.");
      setDraft(null);
      saveResumeText(content);
      setStatus({ kind: "info", text: `Read "${file.name}". Check what we found below.` });
      if (aiOn) await readWithAi(content);
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof Error ? e.message : "Sorry, that file couldn't be read." });
    } finally {
      setLoadingFile(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function readWithAi(content: string) {
    setAiReading(true);
    try {
      const result = await requestAiResumeRead(content);
      saveAiRead(content, result);
      setStatus({ kind: "info", text: "✦ The AI read your resume. Check what it found below." });
    } catch (e) {
      setStatus({
        kind: "error",
        text: `${e instanceof Error ? e.message : "The AI couldn't read your resume right now."} Below is what the built-in reader found instead.`,
      });
    } finally {
      setAiReading(false);
    }
  }

  async function readPasted() {
    if (draft === null) return;
    const content = draft;
    saveResumeText(content);
    setDraft(null);
    setStatus({ kind: "info", text: "Resume read. Check what we found below." });
    if (aiOn) await readWithAi(content);
  }

  function clearResume() {
    if (!window.confirm("Remove your resume from this app? Your saved answers and progress are not affected.")) return;
    saveResumeText("");
    clearAiRead();
    setDraft(null);
    setStatus(null);
  }

  const latestJob = parsed?.jobs[0];
  const available = parsed ? resumeQuestionCount(parsed) : 0;
  const builtInMax = QUESTION_COUNTS.filter((n) => n <= Math.max(5, available)).pop() ?? 5;
  // The AI can write any number of questions; the built-in reader is limited by what it found.
  const countOptions = aiOn ? QUESTION_COUNTS : QUESTION_COUNTS.filter((n) => n <= builtInMax);
  const effectiveCount = Math.min(count, countOptions[countOptions.length - 1]);
  const hasPosting = target.posting.trim().length > 0;

  if (practicing && parsed && saved) {
    return (
      <InterviewPractice
        title={hasPosting || target.title.trim() ? "Job Interview Practice" : "Resume Interview"}
        description=""
        generate={() => generateResumeQuestions(parsed, Math.min(effectiveCount, builtInMax))}
        aiGenerate={
          aiOn
            ? (avoid) =>
                requestAiResumeQuestions({
                  resume: saved,
                  posting: target.posting,
                  jobTitle: target.title,
                  count: effectiveCount,
                  avoid,
                })
            : undefined
        }
        aiLabel={
          hasPosting ? "Questions written by AI from your resume and the job posting" : "Questions written by AI from your resume"
        }
        onExit={() => setPracticing(false)}
        historyInfo={{ type: "Resume", level: "Resume", jobTitle: target.title.trim() || latestJob?.title || "" }}
      />
    );
  }

  const found =
    parsed &&
    (parsed.jobs.length ||
      parsed.skills.length ||
      parsed.certifications.length ||
      parsed.education.length ||
      parsed.awards.length);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-2 text-3xl font-bold text-slate-900">Resume Center</h1>
      <p className="mb-8 text-slate-600">
        Add your resume and practice answering questions about your own jobs, skills and experience.
      </p>

      {/* Step 1: add the resume */}
      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">1. Add your resume</h2>
        <p className="mb-4 text-sm text-slate-600">
          Choose a Word (.docx) or text file from your computer, or copy and paste your resume into the box.
        </p>

        {aiReady && (
          <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
            <span>
              <span className="block font-medium text-slate-900">Use AI to read my resume and write my questions</span>
              <span className="block text-sm text-slate-600">
                The AI reads any resume layout and writes questions about your real jobs. About a penny or two each time.
                Turn off to use the built-in reader.
              </span>
            </span>
          </label>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            ref={fileInput}
            type="file"
            accept=".docx,.txt,.doc,.pdf"
            className="hidden"
            onChange={(e) => onFileChosen(e.target.files?.[0])}
          />
          <button type="button" className={primaryBtn} disabled={loadingFile} onClick={() => fileInput.current?.click()}>
            {loadingFile ? "Reading file..." : "Choose File"}
          </button>
          {saved && (
            <button
              type="button"
              className="rounded-lg border border-red-300 bg-white px-5 py-3 font-medium text-red-600 hover:bg-red-50"
              onClick={clearResume}
            >
              Remove Resume
            </button>
          )}
        </div>

        {status && (
          <p
            className={
              status.kind === "error"
                ? "mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
                : "mb-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900"
            }
          >
            {status.text}
          </p>
        )}

        <label htmlFor="resumeText" className="mb-2 block text-sm font-medium text-slate-700">
          Resume text
        </label>
        <textarea
          id="resumeText"
          rows={10}
          className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
          placeholder="Paste your resume here, or use Choose File above."
          value={text}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={secondaryBtn}
            disabled={!unsavedChanges || !text.trim() || aiReading}
            onClick={readPasted}
          >
            Read My Resume
          </button>
          {aiReading && <span className="text-sm text-indigo-700">✦ The AI is reading your resume... (a few seconds)</span>}
          {unsavedChanges && <span className="text-sm text-amber-700">Click Read My Resume to use your changes.</span>}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {aiOn
            ? "Your resume is saved only in this browser on this computer. With AI on, it is also sent to Anthropic's AI service (the company that makes Claude) so the AI can read it."
            : "Your resume stays in this browser on this computer. It is not uploaded anywhere."}
        </p>
      </section>

      {/* Step 2: what we found, and start */}
      {parsed && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-lg font-semibold text-slate-900">2. What we found</h2>
          <p className="mb-3 text-sm text-slate-600">
            If something is missing or wrong, fix it in the resume text above and click Read My Resume again.
          </p>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            {readByAi ? (
              <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">✦ Read by AI</span>
            ) : (
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Found by the built-in reader</span>
            )}
            {aiOn && !aiParsed && !aiReading && (
              <button
                type="button"
                className="rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
                onClick={() => readWithAi(saved ?? "")}
              >
                ✦ Read It with AI
              </button>
            )}
            {aiReading && <span className="text-sm text-indigo-700">The AI is reading your resume...</span>}
          </div>

          {!found ? (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              We couldn&apos;t find job titles, dates or skills in this text. Make sure each job has its dates (for example
              &quot;2015 - 2020&quot;) and that sections are labeled, like &quot;Experience&quot; and &quot;Skills&quot;. You
              can still practice general questions about your background.
            </p>
          ) : (
            <div className="space-y-5">
              {parsed.jobs.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-600">Jobs</h3>
                  <ul className="space-y-2">
                    {parsed.jobs.map((job, i) => (
                      <li key={i} className="rounded-lg bg-slate-50 p-3">
                        <p className="font-medium text-slate-900">{job.title || "(job title not found)"}</p>
                        <p className="text-sm text-slate-600">
                          {[job.company, job.dates].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {parsed.skills.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-600">Skills</h3>
                  <div className="flex flex-wrap gap-2">
                    {parsed.skills.map((s) => (
                      <Chip key={s}>{s}</Chip>
                    ))}
                  </div>
                </div>
              )}
              {parsed.certifications.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-600">Certifications</h3>
                  <div className="flex flex-wrap gap-2">
                    {parsed.certifications.map((s) => (
                      <Chip key={s}>{s}</Chip>
                    ))}
                  </div>
                </div>
              )}
              {parsed.awards.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-600">Awards</h3>
                  <ul className="list-inside list-disc text-sm text-slate-700">
                    {parsed.awards.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {parsed.education.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-600">Education</h3>
                  <ul className="list-inside list-disc text-sm text-slate-700">
                    {parsed.education.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {aiOn && (
            <div className="mt-6 border-t border-slate-200 pt-6">
              <h3 className="mb-1 font-semibold text-slate-900">The job you&apos;re applying for (optional)</h3>
              <p className="mb-4 text-sm text-slate-600">
                Paste the job posting and the AI will ask about that job&apos;s duties, including anything your resume doesn&apos;t
                show much of yet. Leave it blank for questions about your resume.
              </p>
              <label htmlFor="targetTitle" className="mb-2 block text-sm font-medium text-slate-700">
                Job title
              </label>
              <input
                id="targetTitle"
                type="text"
                className="mb-4 w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                placeholder="Hearing Examiner"
                value={target.title}
                onChange={(e) => saveTarget({ ...target, title: e.target.value })}
              />
              <label htmlFor="targetPosting" className="mb-2 block text-sm font-medium text-slate-700">
                Job posting
              </label>
              <textarea
                id="targetPosting"
                rows={8}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                placeholder="Paste the job posting here: the duties, requirements and qualifications."
                value={target.posting}
                onChange={(e) => saveTarget({ ...target, posting: e.target.value })}
              />
              {(target.title || target.posting) && (
                <button
                  type="button"
                  className="mt-2 text-sm text-slate-500 underline hover:text-slate-800"
                  onClick={() => saveTarget({ title: "", posting: "" })}
                >
                  Clear job
                </button>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-end gap-4 border-t border-slate-200 pt-6">
            <div>
              <label htmlFor="resumeCount" className="mb-2 block text-sm font-medium text-slate-700">
                Number of questions
              </label>
              <select
                id="resumeCount"
                className="rounded-lg border border-slate-300 bg-white p-3 text-slate-900"
                value={effectiveCount}
                onChange={(e) => setCount(Number(e.target.value))}
              >
                {countOptions.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className={primaryBtn} disabled={aiReading} onClick={() => setPracticing(true)}>
              {hasPosting && aiOn ? "Start Interview for This Job" : "Start Resume Interview"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
