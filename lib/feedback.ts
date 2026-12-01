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

export async function isAiConfigured(): Promise<boolean> {
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ check: true }),
    });
    const data = await res.json();
    return Boolean(data.configured);
  } catch {
    return false;
  }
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
      headers: { "content-type": "application/json" },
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
    throw new Error("Couldn't reach the app. Make sure it's still running in VS Code.");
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
    headers: { "content-type": "application/json" },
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
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "read", resume }),
    });
  } catch {
    throw new Error("Couldn't reach the app. Make sure it's still running in VS Code.");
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
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "questions", ...input }),
    });
  } catch {
    throw new Error("Couldn't reach the app. Make sure it's still running in VS Code.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.questions) || data.questions.length === 0) {
    throw new Error(data?.message || "The AI couldn't write questions right now.");
  }
  return data.questions;
}
