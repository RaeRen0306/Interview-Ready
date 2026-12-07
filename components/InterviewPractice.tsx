"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  generateInterview,
  INTERVIEW_TYPES,
  LEVELS,
  QUESTION_COUNTS,
  type InterviewSettings,
  type InterviewType,
  type Level,
  type Question,
} from "@/lib/questions";
import { saveSession, saveSessionFeedback } from "@/lib/history";
import { findOtherJobs, findSaved, saveAnswer } from "@/lib/library";
import { useLibrary } from "./useLibrary";
import FeedbackPanel, { type FeedbackState } from "./FeedbackPanel";
import VoiceAnswer from "./VoiceAnswer";
import MicCheck from "./MicCheck";
import { isAiConfigured, requestAiQuestions, requestFeedback } from "@/lib/feedback";

interface Props {
  title: string;
  description: string;
  // Behavioral and Technical pages lock the type; Custom lets the user pick.
  fixedType?: InterviewType;
  // Resume Center: supplies its own questions and skips the setup form.
  generate?: () => Question[];
  // Resume Center with AI: writes the questions (tried first; "generate" is the backup if it fails).
  aiGenerate?: (avoid?: string[]) => Promise<{ text: string; category: string; tip: string }[]>;
  // The label shown above AI-written questions.
  aiLabel?: string;
  onExit?: () => void;
  historyInfo?: { type: string; level: string; jobTitle: string };
}

const input =
  "w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";
const primaryBtn =
  "rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryBtn =
  "rounded-lg border border-slate-300 bg-white px-6 py-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

export default function InterviewPractice({
  title,
  description,
  fixedType,
  generate,
  aiGenerate,
  aiLabel = "Questions written by AI for this job",
  onExit,
  historyInfo,
}: Props) {
  const [settings, setSettings] = useState<InterviewSettings>({
    jobTitle: "",
    company: "",
    level: "Entry Level",
    type: fixedType ?? "Behavioral",
    count: 5,
  });
  // When "generate" is given, this component is only shown after a button click, so creating questions here is safe.
  // (With "aiGenerate", the questions are written right after the page opens instead.)
  const [questions, setQuestions] = useState<Question[] | null>(() => (generate && !aiGenerate ? generate() : null));
  const [answers, setAnswers] = useState<string[]>(() => (questions ? questions.map(() => "") : []));
  const [index, setIndex] = useState(0);
  const [showTip, setShowTip] = useState(false);
  const [finished, setFinished] = useState(false);
  const [feedbacks, setFeedbacks] = useState<Record<number, FeedbackState>>({});
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [gettingAll, setGettingAll] = useState(false);
  // The saved interview this review belongs to (so AI feedback can be added to it on the Progress page).
  const [sessionId, setSessionId] = useState<string | null>(null);
  // Answers and scores from the previous try, when using "Retry These Questions".
  const [prevAnswers, setPrevAnswers] = useState<string[] | null>(null);
  const [prevScores, setPrevScores] = useState<(number | null)[] | null>(null);
  // AI-written questions: the switch on the setup form, and where the current questions came from.
  const [useAi, setUseAi] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [questionSource, setQuestionSource] = useState<"ai" | "builtin">("builtin");
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  // Voice mode: questions are read out loud and answers can be spoken.
  const [voiceMode, setVoiceMode] = useState(false);
  // True after the person taps Start Answering; false after they tap Stop. Used to turn the mic back on for the next question.
  const [handsFree, setHandsFree] = useState(false);

  // Find out whether the AI is set up, so the setup form can offer AI-written questions.
  useEffect(() => {
    if (generate) return;
    let active = true;
    isAiConfigured().then((ready) => {
      if (active) setAiReady(ready);
    });
    return () => {
      active = false;
    };
  }, [generate]);

  // Resume Center with AI: write the first set of questions as soon as the page opens (once).
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!aiGenerate || autoStarted.current) return;
    autoStarted.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const library = useLibrary();

  function update<K extends keyof InterviewSettings>(key: K, value: InterviewSettings[K]) {
    setSettings((s) => ({ ...s, [key]: value }));
  }

  // Starts a new interview. "avoid" lists questions to not repeat (used by Practice Again).
  async function start(avoid?: string[]) {
    let qs: Question[];
    let source: "ai" | "builtin" = "builtin";
    setAiNotice(null);
    if (generate && aiGenerate) {
      setGenerating(true);
      try {
        const aiQs = await aiGenerate(avoid);
        qs = aiQs.map((q, i) => ({ id: `ai${i + 1}`, text: q.text, category: q.category, tip: q.tip }));
        source = "ai";
      } catch (e) {
        qs = generate();
        setAiNotice(
          `${e instanceof Error ? e.message : "The AI couldn't write questions right now."} These are the built-in questions instead.`,
        );
      } finally {
        setGenerating(false);
      }
    } else if (generate) {
      qs = generate();
    } else if (useAi && aiReady) {
      setGenerating(true);
      try {
        const aiQs = await requestAiQuestions({ ...settings, avoid });
        qs = aiQs.map((q, i) => ({ id: `ai${i + 1}`, text: q.text, category: q.category, tip: q.tip }));
        source = "ai";
      } catch (e) {
        qs = generateInterview(settings);
        setAiNotice(
          `${e instanceof Error ? e.message : "The AI couldn't write questions right now."} These are the built-in questions instead.`,
        );
      } finally {
        setGenerating(false);
      }
    } else {
      qs = generateInterview(settings);
    }
    setQuestionSource(source);
    setQuestions(qs);
    setAnswers(qs.map(() => ""));
    setIndex(0);
    setShowTip(false);
    setFinished(false);
    setFeedbacks({});
    setPrevAnswers(null);
    setPrevScores(null);
  }

  // Same questions again, keeping the last answers and scores to compare against.
  function retry() {
    if (!questions) return;
    setPrevAnswers(answers);
    setPrevScores(questions.map((_, i) => feedbacks[i]?.feedback?.score ?? null));
    setAnswers(questions.map(() => ""));
    setIndex(0);
    setShowTip(false);
    setFinished(false);
    setFeedbacks({});
    window.scrollTo(0, 0);
  }

  function goTo(i: number) {
    setIndex(i);
    setShowTip(false);
  }

  function finish() {
    if (!questions) return;
    const id = `${Date.now()}`;
    setSessionId(id);
    saveSession({
      id,
      date: new Date().toISOString(),
      title,
      type: historyInfo?.type ?? settings.type,
      jobTitle: historyInfo?.jobTitle ?? settings.jobTitle.trim(),
      company: historyInfo ? "" : settings.company.trim(),
      level: historyInfo?.level ?? settings.level,
      total: questions.length,
      answered: answers.filter((a) => a.trim().length > 0).length,
      questions: questions.map((q) => ({ text: q.text, category: q.category, tip: q.tip })),
      answers: answers.map((a) => a.trim()),
      feedback: questions.map(() => null),
    });
    setFinished(true);
    isAiConfigured().then(setAiReady);
  }

  const feedbackContext = {
    jobTitle: historyInfo?.jobTitle ?? settings.jobTitle.trim(),
    company: historyInfo ? "" : settings.company.trim(),
    level: historyInfo?.level ?? settings.level,
  };

  async function getFeedback(i: number) {
    if (!questions || !answers[i].trim()) return;
    setFeedbacks((f) => ({ ...f, [i]: { status: "loading" } }));
    try {
      const feedback = await requestFeedback(questions[i], answers[i].trim(), feedbackContext);
      setFeedbacks((f) => ({ ...f, [i]: { status: "done", feedback } }));
      if (sessionId) saveSessionFeedback(sessionId, i, feedback);
    } catch (e) {
      setFeedbacks((f) => ({
        ...f,
        [i]: { status: "error", error: e instanceof Error ? e.message : "Something went wrong." },
      }));
    }
  }

  async function getAllFeedback() {
    if (!questions) return;
    setGettingAll(true);
    for (let i = 0; i < questions.length; i++) {
      const current = feedbacks[i]?.status;
      if (answers[i].trim() && current !== "done" && current !== "loading") {
        await getFeedback(i);
      }
    }
    setGettingAll(false);
  }

  function saveImproved(i: number, text: string) {
    if (!questions) return;
    saveAnswer({
      question: questions[i].text,
      category: questions[i].category,
      answer: text.trim(),
      jobTitle: feedbackContext.jobTitle,
    });
  }

  function saveToLibrary(i: number) {
    if (!questions || !answers[i].trim()) return;
    saveAnswer({
      question: questions[i].text,
      category: questions[i].category,
      answer: answers[i].trim(),
      jobTitle: feedbackContext.jobTitle,
    });
  }

  // "saved" = library has this exact answer, "changed" = library has a different answer, "none" = not in library.
  function libraryStatus(i: number): "saved" | "changed" | "none" {
    if (!questions || !library) return "none";
    const saved = findSaved(library, questions[i].text, feedbackContext.jobTitle);
    if (!saved) return "none";
    return saved.answer.trim() === answers[i].trim() ? "saved" : "changed";
  }

  function backToSetup() {
    if (onExit) {
      onExit();
      return;
    }
    setQuestions(null);
    setFinished(false);
  }

  // ---------- Resume Center with AI: waiting for the questions ----------
  if (!questions && generate) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-6 text-3xl font-bold text-slate-900">{title}</h1>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-6 text-indigo-900">
          <p className="font-medium">Writing your questions... (a few seconds)</p>
          <p className="mt-1 text-sm">The AI is reading what you gave it and writing questions just for you.</p>
          {onExit && (
            <button type="button" className={`${secondaryBtn} mt-4`} onClick={onExit}>
              Cancel
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------- Step 1: setup form ----------
  if (!questions) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-2 text-3xl font-bold text-slate-900">{title}</h1>
        <p className="mb-8 text-slate-600">{description}</p>

        <form
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <div>
            <label htmlFor="jobTitle" className="mb-2 block font-medium text-slate-800">
              Job Title {fixedType ? <span className="font-normal text-slate-500">(optional)</span> : null}
            </label>
            <input
              id="jobTitle"
              type="text"
              placeholder="Software Engineer"
              className={input}
              value={settings.jobTitle}
              onChange={(e) => update("jobTitle", e.target.value)}
              required={!fixedType}
            />
          </div>

          <div>
            <label htmlFor="company" className="mb-2 block font-medium text-slate-800">
              Company Name <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <input
              id="company"
              type="text"
              placeholder="Google"
              className={input}
              value={settings.company}
              onChange={(e) => update("company", e.target.value)}
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="level" className="mb-2 block font-medium text-slate-800">
                Experience Level
              </label>
              <select
                id="level"
                className={input}
                value={settings.level}
                onChange={(e) => update("level", e.target.value as Level)}
              >
                {LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="count" className="mb-2 block font-medium text-slate-800">
                Number of Questions
              </label>
              <select
                id="count"
                className={input}
                value={settings.count}
                onChange={(e) => update("count", Number(e.target.value))}
              >
                {QUESTION_COUNTS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!fixedType && (
            <div>
              <label htmlFor="type" className="mb-2 block font-medium text-slate-800">
                Interview Type
              </label>
              <select
                id="type"
                className={input}
                value={settings.type}
                onChange={(e) => update("type", e.target.value as InterviewType)}
              >
                {INTERVIEW_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
          )}

          {aiReady && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5"
                checked={useAi}
                onChange={(e) => setUseAi(e.target.checked)}
              />
              <span>
                <span className="block font-medium text-slate-900">Use AI to write questions for this job</span>
                <span className="block text-sm text-slate-600">
                  Questions written for your exact job title, company and level. Turn off to use the built-in questions.
                </span>
              </span>
            </label>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5"
              checked={voiceMode}
              onChange={(e) => setVoiceMode(e.target.checked)}
            />
            <span>
              <span className="block font-medium text-slate-900">🎤 Voice mode: hear the questions and answer out loud</span>
              <span className="block text-sm text-slate-600">
                Feels more like a real interview. You&apos;ll need your sound on and a working microphone.
              </span>
            </span>
          </label>
          {voiceMode && <MicCheck />}

          <button type="submit" className={primaryBtn} disabled={generating}>
            {generating ? "Writing your questions... (a few seconds)" : "Generate Interview"}
          </button>
        </form>
      </div>
    );
  }

  const answeredCount = answers.filter((a) => a.trim().length > 0).length;
  const unsavedCount = questions.filter((_, i) => answers[i].trim() && libraryStatus(i) !== "saved").length;
  const needFeedbackCount = questions.filter((_, i) => answers[i].trim() && feedbacks[i]?.status !== "done").length;

  // ---------- Step 3: review ----------
  if (finished) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Interview Complete</h1>
            <p className="mt-1 text-slate-600">
              You answered {answeredCount} of {questions.length} questions. Review your answers below.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 print:hidden">
            {aiReady && needFeedbackCount > 0 && (
              <button
                type="button"
                className="rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                disabled={gettingAll}
                onClick={getAllFeedback}
              >
                {gettingAll ? "Getting Feedback..." : `Get AI Feedback on All (${needFeedbackCount})`}
              </button>
            )}
            {unsavedCount > 0 && (
              <button
                type="button"
                className={secondaryBtn}
                onClick={() => questions.forEach((_, i) => libraryStatus(i) !== "saved" && saveToLibrary(i))}
              >
                Save All to Library ({unsavedCount})
              </button>
            )}
            <button type="button" className={secondaryBtn} onClick={() => window.print()}>
              Print / Save PDF
            </button>
            <button type="button" className={secondaryBtn} onClick={backToSetup}>
              Change Settings
            </button>
            <button type="button" className={secondaryBtn} onClick={retry}>
              Retry These Questions
            </button>
            <button
              type="button"
              className={primaryBtn}
              disabled={generating}
              onClick={() => start(questions.map((q) => q.text))}
            >
              {generating ? "Writing New Questions..." : "Practice Again"}
            </button>
          </div>
        </div>

        {aiReady === false && answeredCount > 0 && (
          <div className="mb-6 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900 print:hidden">
            <span className="font-semibold">AI feedback is available but not set up yet.</span> Once it&apos;s set up, an AI coach
            can score each answer and suggest a stronger version.{" "}
            <Link href="/dashboard/settings" className="font-medium underline">
              See Settings
            </Link>
          </div>
        )}

        <ol className="space-y-4">
          {questions.map((q, i) => (
            <li key={q.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-blue-600">
                Question {i + 1} · {q.category}
              </p>
              <p className="mb-3 font-medium text-slate-900">{q.text}</p>
              {answers[i].trim() ? (
                <>
                  <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-slate-700">{answers[i]}</p>
                  {prevScores?.[i] != null && (
                    <p className="mt-2 text-sm text-slate-600">
                      Last try scored <span className="font-semibold">{prevScores[i]} / 5</span>. Get AI feedback to compare.
                    </p>
                  )}
                  <div className="mt-2 print:hidden">
                    {libraryStatus(i) === "saved" ? (
                      <span className="inline-block rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-700">
                        ✓ Saved to library
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="rounded-lg border border-blue-600 bg-white px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50"
                        onClick={() => saveToLibrary(i)}
                      >
                        {libraryStatus(i) === "changed" ? "Replace answer in library" : "Save to library"}
                      </button>
                    )}
                  </div>
                  {aiReady && (
                    <div className="mt-3">
                      <FeedbackPanel
                        state={feedbacks[i]}
                        onRequest={() => getFeedback(i)}
                        onSaveImproved={(text) => saveImproved(i, text)}
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="italic text-slate-400">No answer written.</p>
              )}
              <p className="mt-3 text-sm text-slate-500">
                <span className="font-medium">Tip:</span> {q.tip}
              </p>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-center print:hidden">
          <Link href="/dashboard/progress" className="text-blue-600 hover:underline">
            See your progress
          </Link>
          <span className="mx-3 text-slate-300">|</span>
          <Link href="/dashboard/library" className="text-blue-600 hover:underline">
            Open answer library
          </Link>
        </p>
      </div>
    );
  }

  // ---------- Step 2: one question at a time ----------
  const q = questions[index];
  const savedForThis = library ? findSaved(library, q.text, feedbackContext.jobTitle) : undefined;
  const otherJobAnswer = library && !savedForThis ? findOtherJobs(library, q.text, feedbackContext.jobTitle)[0] : undefined;
  const lastTry = prevAnswers?.[index]?.trim() ?? "";
  const isLast = index === questions.length - 1;
  const percent = Math.round(((index + 1) / questions.length) * 100);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <div className="flex items-center gap-4">
          <button
            type="button"
            className={
              voiceMode
                ? "rounded-full bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-700"
                : "rounded-full border border-slate-300 px-3 py-1 text-sm font-medium text-slate-600 hover:bg-slate-50"
            }
            onClick={() => setVoiceMode((v) => !v)}
          >
            🎤 Voice: {voiceMode ? "On" : "Off"}
          </button>
          <button type="button" className="text-sm text-slate-500 hover:text-slate-800" onClick={backToSetup}>
            Exit
          </button>
        </div>
      </div>

      {aiNotice && index === 0 && (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{aiNotice}</p>
      )}
      {questionSource === "ai" && (
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-indigo-600">✦ {aiLabel}</p>
      )}

      <div className="mb-2 flex justify-between text-sm text-slate-600">
        <span>
          Question {index + 1} of {questions.length}
        </span>
        <span>{answeredCount} answered</span>
      </div>
      <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-blue-600 transition-all" style={{ width: `${percent}%` }} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="mb-3 inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          {q.category}
        </span>
        <p className="mb-5 text-xl font-medium text-slate-900">{q.text}</p>

        <button
          type="button"
          className="mb-4 text-sm font-medium text-blue-600 hover:underline"
          onClick={() => setShowTip((v) => !v)}
        >
          {showTip ? "Hide tip" : "Show tip"}
        </button>
        {showTip && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{q.tip}</p>
        )}

        {lastTry && lastTry !== answers[index].trim() && (
          <div className="mb-4 rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800">
            <p className="mb-2 font-medium">
              Your last try{prevScores?.[index] != null ? ` (scored ${prevScores[index]} / 5)` : ""}:
            </p>
            <p className="mb-3 whitespace-pre-wrap text-slate-700">{lastTry}</p>
            <button
              type="button"
              className="rounded-lg border border-slate-400 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
              onClick={() => {
                if (answers[index].trim() && !window.confirm("Replace what you've typed with your last try?")) return;
                setAnswers((prev) => prev.map((a, i) => (i === index ? lastTry : a)));
              }}
            >
              Start from my last try
            </button>
          </div>
        )}

        {!savedForThis && otherJobAnswer && otherJobAnswer.answer.trim() !== answers[index].trim() && (
          <div className="mb-4 rounded-lg border border-teal-200 bg-teal-50/60 p-3 text-sm text-teal-900">
            <p className="mb-2 font-medium">
              You saved an answer to this question for {otherJobAnswer.jobTitle ? `"${otherJobAnswer.jobTitle}"` : "another interview"}.
              You can start from it and adjust it for this job.
            </p>
            <p className="mb-3 whitespace-pre-wrap text-teal-800">{otherJobAnswer.answer}</p>
            <button
              type="button"
              className="rounded-lg border border-teal-600 bg-white px-3 py-1.5 font-medium text-teal-700 hover:bg-teal-50"
              onClick={() => {
                if (answers[index].trim() && !window.confirm("Replace what you've typed with that saved answer?")) return;
                setAnswers((prev) => prev.map((a, i) => (i === index ? otherJobAnswer.answer : a)));
              }}
            >
              Start from that answer
            </button>
          </div>
        )}

        {savedForThis && savedForThis.answer.trim() !== answers[index].trim() && (
          <div className="mb-4 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
            <p className="mb-2 font-medium">
              You have a saved answer for this question{feedbackContext.jobTitle ? ` for "${feedbackContext.jobTitle}"` : ""}.
            </p>
            <p className="mb-3 whitespace-pre-wrap text-teal-800">{savedForThis.answer}</p>
            <button
              type="button"
              className="rounded-lg bg-teal-600 px-3 py-1.5 font-medium text-white hover:bg-teal-700"
              onClick={() => {
                if (answers[index].trim() && !window.confirm("Replace what you've typed with your saved answer?")) return;
                setAnswers((prev) => prev.map((a, i) => (i === index ? savedForThis.answer : a)));
              }}
            >
              Use my saved answer
            </button>
          </div>
        )}

        {voiceMode && (
          <VoiceAnswer
            key={index}
            questionText={q.text}
            autoRead
            autoListen={handsFree}
            onAnsweringChoice={setHandsFree}
            onAppend={(text) =>
              setAnswers((prev) => prev.map((a, i) => (i === index ? (a.trim() ? `${a.trimEnd()} ${text}` : text) : a)))
            }
          />
        )}

        <label htmlFor="answer" className="mb-2 block text-sm font-medium text-slate-700">
          Your answer
        </label>
        <textarea
          id="answer"
          rows={8}
          className={input}
          placeholder={
            voiceMode
              ? "Click Start Answering and speak, or type here."
              : "Type your answer here, or practice saying it out loud and jot down key points."
          }
          value={answers[index]}
          onChange={(e) => {
            const value = e.target.value;
            setAnswers((prev) => prev.map((a, i) => (i === index ? value : a)));
          }}
        />
      </div>

      <div className="mt-6 flex justify-between gap-3">
        <button type="button" className={secondaryBtn} disabled={index === 0} onClick={() => goTo(index - 1)}>
          Previous
        </button>
        {isLast ? (
          <button type="button" className={primaryBtn} onClick={finish}>
            Finish Interview
          </button>
        ) : (
          <button type="button" className={primaryBtn} onClick={() => goTo(index + 1)}>
            Next Question
          </button>
        )}
      </div>
    </div>
  );
}
