"use client";

import { SCORE_LABELS } from "@/lib/feedback";
import type { SessionRecord } from "@/lib/history";

function formatDate(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function scoreColor(score: number) {
  if (score >= 4) return "bg-teal-100 text-teal-800";
  if (score === 3) return "bg-amber-100 text-amber-800";
  return "bg-red-100 text-red-800";
}

// One past interview, shown in full: every question, the answer given, and any AI feedback.
export default function SessionDetail({ session, onBack }: { session: SessionRecord; onBack: () => void }) {
  const details = session.questions && session.answers;
  const job = [session.jobTitle, session.company].filter(Boolean).join(" at ");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-3 text-sm font-medium text-blue-600 hover:underline print:hidden"
          >
            ← Back to Progress
          </button>
          <h1 className="text-3xl font-bold text-slate-900">{session.title}</h1>
          <p className="mt-1 text-slate-600">
            {[formatDate(session.date), job, session.level].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-slate-600">
            Answered {session.answered} of {session.total} questions
          </p>
        </div>
        {details && (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 print:hidden"
          >
            Print / Save PDF
          </button>
        )}
      </div>

      {!details ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-slate-600">
          The questions and answers for this interview weren&apos;t saved. Full details are kept for interviews finished
          from November 29, 2026 on.
        </div>
      ) : (
        <ol className="space-y-4">
          {session.questions!.map((q, i) => {
            const answer = session.answers?.[i] ?? "";
            const fb = session.feedback?.[i] ?? null;
            return (
              <li key={i} className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-blue-600">
                  Question {i + 1} · {q.category}
                </p>
                <p className="mb-3 font-medium text-slate-900">{q.text}</p>
                {answer ? (
                  <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-slate-700">{answer}</p>
                ) : (
                  <p className="italic text-slate-400">No answer written.</p>
                )}

                {fb && (
                  <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 text-sm">
                    <div className="mb-2 flex flex-wrap items-center gap-3">
                      <span className={`rounded-full px-3 py-1 font-semibold ${scoreColor(fb.score)}`}>
                        {fb.score} / 5 · {SCORE_LABELS[fb.score]}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700">AI Coach</span>
                    </div>
                    {fb.summary && <p className="mb-2 text-slate-800">{fb.summary}</p>}
                    {fb.improvements.length > 0 && (
                      <ul className="mb-2 space-y-1 text-slate-800">
                        {fb.improvements.map((s) => (
                          <li key={s} className="flex gap-2">
                            <span className="text-amber-600">→</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {fb.toReachFive && (
                      <p className="mb-2 text-slate-800">
                        <span className="font-semibold text-indigo-800">To reach a 5: </span>
                        {fb.toReachFive}
                      </p>
                    )}
                    {fb.improvedAnswer && fb.score < 5 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer font-medium text-indigo-700">Show the stronger version</summary>
                        <p className="mt-2 whitespace-pre-wrap rounded-lg bg-white p-3 text-slate-800">{fb.improvedAnswer}</p>
                      </details>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
