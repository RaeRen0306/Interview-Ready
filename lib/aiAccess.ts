// Who may use the AI, and friendly AI error messages. Runs on the app's server side only.
//
// Tester codes: on the public website, TESTER_CODES lists the codes that turn the AI on
// (comma-separated, for example: REVIEW-ANN,REVIEW-RAE). When TESTER_CODES is not set,
// as on your own computers, the AI works without a code.
//
// Each code gets a daily allowance of AI uses (TESTER_DAILY_LIMIT, default 60). This count is
// kept in the server's short-term memory, so it is a soft limit; the monthly spending cap on the
// AI account is the hard safety net.

const DEFAULT_DAILY_LIMIT = 60;
const uses = new Map<string, { day: string; count: number }>();

export function testerCodes(): string[] {
  return (process.env.TESTER_CODES ?? "")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
}

export function codesRequired(): boolean {
  return testerCodes().length > 0;
}

export function codeFrom(request: Request): string {
  return (request.headers.get("x-tester-code") ?? "").trim().toUpperCase();
}

export function codeAccepted(request: Request): boolean {
  return !codesRequired() || testerCodes().includes(codeFrom(request));
}

function dailyLimit(): number {
  const n = Number(process.env.TESTER_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAILY_LIMIT;
}

// Returns a response to send back if this person may not use the AI right now, or null if they may.
export function checkAiAccess(request: Request): Response | null {
  if (!codesRequired()) return null;
  const code = codeFrom(request);
  if (!code || !testerCodes().includes(code)) {
    return Response.json(
      {
        error: "needs_code",
        message: "This AI feature needs a tester code. Enter yours on the Settings page.",
      },
      { status: 403 },
    );
  }
  const today = new Date().toISOString().slice(0, 10);
  const entry = uses.get(code);
  if (!entry || entry.day !== today) {
    uses.set(code, { day: today, count: 1 });
    return null;
  }
  if (entry.count >= dailyLimit()) {
    return Response.json(
      {
        error: "daily_limit",
        message:
          "You've used today's AI practice. It resets tomorrow. You can keep practicing with the built-in questions.",
      },
      { status: 429 },
    );
  }
  entry.count += 1;
  return null;
}

// A plain-language message for an error from the AI service.
export function aiErrorMessage(status: number, detail: string): string {
  if (/credit balance|billing|insufficient/i.test(detail) || status === 402) {
    return "The AI coach is taking a short break right now. Please try again later. You can keep practicing with the built-in questions.";
  }
  if (status === 401) return "The AI key wasn't accepted. Check that it was copied correctly.";
  if (status === 429) return "The AI service is busy right now. Wait a minute and try again.";
  if (status === 529 || status >= 500) return "The AI service is having a problem. Try again in a moment.";
  return "The AI service turned down the request. Try again in a moment.";
}
