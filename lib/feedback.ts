// Browser-side helpers for AI feedback. They talk to the app's own /api/feedback route.

import { normalizeAiResume, type ParsedResume } from "./resume";

export interface Feedback {
  score: number; // 1 to 5
  summary: string;
  strengths: string[];
  improvements: string[];
  toReachFive?: string; // for scores of 3 or 4: what would make it a 5
  improvedAnswer: string;
}

export interface FeedbackContext {
  jobTitle: string;
  company: string;
  level: string;
}

// ---------- Tester code (needed for the AI on the public website) ----------

const TESTER_KEY = "interview-ready-tester-code";

export function getTesterCode(): string {
  try {
    return localStorage.getItem(TESTER_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveTesterCode(code: string) {
  try {
    const clean = code.trim().toUpperCase();
    if (clean) localStorage.setItem(TESTER_KEY, clean);
    else localStorage.removeItem(TESTER_KEY);
  } catch {
    // Storage unavailable.
  }
}

// Headers for every AI request: includes the tester code when there is one.
function aiHeaders(): Record<string, string> {
  const code = getTesterCode();
  return code ? { "content-type": "application/json", "x-tester-code": code } : { "content-type": "application/json" };
}

export interface AiStatus {
  configured: boolean; // an AI key is set up
  needsCode: boolean; // this copy of the app (the public website) asks for a tester code
  codeOk: boolean; // the saved code was accepted (always true when no code is needed)
}

export async function checkAiStatus(): Promise<AiStatus> {
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: aiHeaders(),
      body: JSON.stringify({ check: true }),
    });
    const data = await res.json();
    return {
      configured: Boolean(data.configured),
      needsCode: Boolean(data.needsCode),
      codeOk: data.codeOk === undefined ? true : Boolean(data.codeOk),
    };
  } catch {
    return { configured: false, needsCode: false, codeOk: false };
  }
}

// True when the AI can be used right now (set up, and the tester code accepted if one is needed).
export async function isAiConfigured(): Promise<boolean> {
  const status = await checkAiStatus();
  return status.configured && status.codeOk;
}

export async function requestFeedback(
  question: { text: string; category: string },
  answer: string,
  context: FeedbackContext,
): Promise<Feedback> {
  let res: Response;
  try {
    res = await fetch("/api/feedback", {
      method: "POST",
      headers: aiHeaders(),
      body: JSON.stringify({
        question: question.text,
        category: question.category,
        answer,
        jobTitle: context.jobTitle,
        company: context.company,
        level: context.level,
      }),
    });
  } catch {
    throw new Error("Couldn't reach the app. Check your internet connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.feedback) {
    throw new Error(data?.message || "Something went wrong getting feedback. Try again.");
  }
  return data.feedback as Feedback;
}

export const SCORE_LABELS: Record<number, string> = {
  1: "Needs work",
  2: "Getting there",
  3: "Solid start",
  4: "Strong",
  5: "Excellent",
};

// Asks the AI to write interview questions. Throws if the AI isn't available,
// so the caller can fall back to the built-in questions.
export async function requestAiQuestions(settings: {
  jobTitle: string;
  company: string;
  level: string;
  type: string;
  count: number;
  avoid?: string[];
}): Promise<{ text: string; category: string; tip: string }[]> {
  const res = await fetch("/api/questions", {
    method: "POST",
    headers: aiHeaders(),
    body: JSON.stringify(settings),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.questions) || data.questions.length === 0) {
    throw new Error(data?.message || "The AI couldn't write questions right now.");
  }
  return data.questions;
}

// Asks the AI to read a resume. Throws if it can't, so the built-in reader can be used instead.
export async function requestAiResumeRead(resume: string): Promise<ParsedResume> {
  let res: Response;
  try {
    res = await fetch("/api/resume", {
      method: "POST",
      headers: aiHeaders(),
      body: JSON.stringify({ mode: "read", resume }),
    });
  } catch {
    throw new Error("Couldn't reach the app. Check your internet connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.resume) {
    throw new Error(data?.message || "The AI couldn't read your resume right now.");
  }
  return normalizeAiResume(data.resume);
}

// Asks the AI to write questions from a resume and, optionally, a job posting.
export async function requestAiResumeQuestions(input: {
  resume: string;
  posting?: string;
  jobTitle?: string;
  count: number;
  avoid?: string[];
}): Promise<{ text: string; category: string; tip: string }[]> {
  let res: Response;
  try {
    res = await fetch("/api/resume", {
      method: "POST",
      headers: aiHeaders(),
      body: JSON.stringify({ mode: "questions", ...input }),
    });
  } catch {
    throw new Error("Couldn't reach the app. Check your internet connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.questions) || data.questions.length === 0) {
    throw new Error(data?.message || "The AI couldn't write questions right now.");
  }
  return data.questions;
}
