// Saves finished practice sessions in the browser (localStorage) for the Progress page.

import type { Feedback } from "./feedback";

export interface SessionQuestion {
  text: string;
  category: string;
  tip: string;
}

export interface SessionRecord {
  id: string;
  date: string; // ISO date
  title: string;
  type: string;
  jobTitle: string;
  company: string;
  level: string;
  total: number;
  answered: number;
  // Full details (interviews saved from Nov 29, 2026 on). Older records only have the summary above.
  questions?: SessionQuestion[];
  answers?: string[];
  feedback?: (Feedback | null)[];
}

// Full details are kept for this many of the most recent interviews; older ones keep just the summary.
const KEEP_DETAILS = 60;

function stripDetails(r: SessionRecord): SessionRecord {
  const copy = { ...r };
  delete copy.questions;
  delete copy.answers;
  delete copy.feedback;
  return copy;
}

// Writes the list, trimming details from older interviews if the browser's storage is full.
function writeHistory(list: SessionRecord[]) {
  let trimmed = list.slice(0, 200).map((r, i) => (i < KEEP_DETAILS ? r : stripDetails(r)));
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      localStorage.setItem(KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new Event(EVENT));
      return;
    } catch {
      // Storage full: keep details for fewer interviews and try again.
      const keep = Math.max(1, Math.floor(KEEP_DETAILS / 2 ** (attempt + 1)));
      trimmed = trimmed.map((r, i) => (i < keep ? r : stripDetails(r)));
    }
  }
}

const KEY = "interview-ready-history";
const EVENT = "interview-ready-history-changed";

export function getHistoryRaw(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseHistory(raw: string): SessionRecord[] {
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveSession(record: SessionRecord) {
  try {
    const list = parseHistory(getHistoryRaw());
    list.unshift(record);
    writeHistory(list);
  } catch {
    // Storage can be unavailable (private mode). Practice still works, it just isn't saved.
  }
}

// Adds AI feedback for one question to an interview that was already saved.
export function saveSessionFeedback(sessionId: string, index: number, feedback: Feedback) {
  try {
    const list = parseHistory(getHistoryRaw());
    const record = list.find((r) => r.id === sessionId);
    if (!record || !record.questions) return;
    const fb = record.feedback ?? record.questions.map(() => null);
    fb[index] = feedback;
    record.feedback = fb;
    writeHistory(list);
  } catch {
    // ignore
  }
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore
  }
}

// For React's useSyncExternalStore.
export function subscribeHistory(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
