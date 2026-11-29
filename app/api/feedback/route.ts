// AI feedback on interview answers.
// Runs on the app's server side only, so the API key is never sent to the browser.
// The key lives in the file .env.local as ANTHROPIC_API_KEY=...

const DEFAULT_MODEL = "claude-haiku-4-5";
const MAX_ANSWER_LENGTH = 6000;

interface FeedbackRequest {
  check?: boolean;
  question?: string;
  answer?: string;
  category?: string;
  jobTitle?: string;
  company?: string;
  level?: string;
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

const SYSTEM_PROMPT = `You are an experienced, encouraging interview coach. You review one answer to one interview question and give honest, practical, consistent feedback.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{
  "score": <whole number 1-5>,
  "summary": "<one or two plain-language sentences on how the answer comes across>",
  "strengths": ["<what worked>", ...],
  "improvements": ["<specific, actionable suggestion>", ...],
  "toReachFive": "<for a score of 3 or 4: one sentence saying exactly what would make this a 5. For 1, 2 or 5: an empty string>",
  "improvedAnswer": "<a version of the answer that would earn a 5, written in the candidate's own voice, first person>"
}

Scoring guide (score the answer as written, the way a real interviewer would):
- 1 = missing, off-topic or not a serious answer.
- 2 = on topic but too thin, vague or generic to be convincing.
- 3 = acceptable and relevant, but missing a concrete example, a clear result, or a link to this job.
- 4 = strong: relevant, specific and well organized, with only small things to tighten.
- 5 = excellent: directly answers the question, is relevant to the job, uses specific details or a real example (for "tell me about a time" questions: situation, actions and result), is well organized and a sensible length to say out loud. A 5 does NOT have to be perfect; give a 5 whenever an experienced interviewer would be clearly impressed.

Be consistent and fair:
- Do not hold back a 5 just because the wording could be different or slightly shorter. Small style preferences are not a reason to lower the score.
- An answer that already does what the scoring guide asks for scores 4 or 5, even if you would phrase it differently.
- If the answer still contains unfilled placeholders in [square brackets], it cannot score above 3; say that the brackets need real details.

Feedback rules:
- Use plain, everyday language. No jargon.
- Give 1 to 3 strengths.
- Give 1 to 3 improvements for scores 1 to 4. For a score of 5, give at most one small optional finishing touch, or none (an empty list).
- The improved answer must be written so that it would earn a 5 under this same scoring guide. It must only use facts the candidate gave. Do not invent jobs, numbers, names or events. Where an important detail is missing, write a short bracketed placeholder like [add a specific result] so the candidate can fill it in. For a score of 5, the improved answer may be the same answer lightly polished.
- Keep the improved answer to what someone could say out loud in about 1 to 2 minutes.`;

function extractJson(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const data = JSON.parse(text.slice(start, end + 1));
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function toStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "").slice(0, 3) : [];
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();

  let body: FeedbackRequest;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request", message: "The request couldn't be read." }, 400);
  }

  // Lets the app ask "is AI set up?" without spending anything.
  if (body.check) return json({ configured: Boolean(apiKey) });

  if (!apiKey) {
    return json(
      { error: "no_key", message: "AI feedback isn't set up yet. See the Settings page for how to add your key." },
      503,
    );
  }

  const question = (body.question ?? "").trim();
  const answer = (body.answer ?? "").trim();
  if (!question || !answer) {
    return json({ error: "bad_request", message: "There's no answer to review." }, 400);
  }
  if (answer.length > MAX_ANSWER_LENGTH) {
    return json({ error: "too_long", message: "That answer is too long to review. Try shortening it." }, 400);
  }

  const context = [
    body.jobTitle ? `Job: ${body.jobTitle}` : "",
    body.company ? `Company: ${body.company}` : "",
    body.level ? `Experience level: ${body.level}` : "",
    body.category ? `Question type: ${body.category}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const userMessage = `${context ? context + "\n\n" : ""}Interview question:\n${question}\n\nCandidate's answer:\n${answer}`;

  let apiResponse: Response;
  try {
    apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL,
        max_tokens: 1400,
        temperature: 0.2,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userMessage }],
      }),
    });
  } catch {
    return json({ error: "network", message: "Couldn't reach the AI service. Check your internet connection." }, 502);
  }

  if (!apiResponse.ok) {
    const status = apiResponse.status;
    const message =
      status === 401
        ? "The AI key wasn't accepted. Check that it was copied correctly into .env.local."
        : status === 400 || status === 402 || status === 403
          ? "The AI service turned down the request. Your account may need credit added."
          : status === 429
            ? "The AI service is busy or your usage limit was reached. Wait a minute and try again."
            : "The AI service had a problem. Try again in a moment.";
    return json({ error: "api_error", status, message }, 502);
  }

  const data = (await apiResponse.json()) as { content?: { type: string; text?: string }[] };
  const text = (data.content ?? [])
    .filter((c) => c.type === "text" && c.text)
    .map((c) => c.text)
    .join("\n");
  const parsed = extractJson(text);
  if (!parsed) {
    return json({ error: "bad_reply", message: "The AI's reply couldn't be read. Try again." }, 502);
  }

  const score = Math.min(5, Math.max(1, Math.round(Number(parsed.score) || 3)));
  return json({
    feedback: {
      score,
      summary: typeof parsed.summary === "string" ? parsed.summary : "",
      strengths: toStringList(parsed.strengths),
      improvements: score === 5 ? toStringList(parsed.improvements).slice(0, 1) : toStringList(parsed.improvements),
      toReachFive: score >= 3 && score <= 4 && typeof parsed.toReachFive === "string" ? parsed.toReachFive : "",
      improvedAnswer: typeof parsed.improvedAnswer === "string" ? parsed.improvedAnswer : "",
    },
  });
}
