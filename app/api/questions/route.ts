// AI-written interview questions for any job.
// Runs on the app's server side only, so the API key is never sent to the browser.

import { aiErrorMessage, checkAiAccess } from "@/lib/aiAccess";

const DEFAULT_MODEL = "claude-haiku-4-5";
const TYPES = ["Behavioral", "Technical", "Mixed"];
const LEVELS = ["Entry Level", "Mid Level", "Senior Level"];

interface QuestionsRequest {
  jobTitle?: string;
  company?: string;
  level?: string;
  type?: string;
  count?: number;
  avoid?: string[];
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

const SYSTEM_PROMPT = `You are an experienced hiring manager who writes realistic interview questions.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{
  "questions": [
    { "text": "<the question, as an interviewer would ask it>", "category": "<2 or 3 word topic, e.g. Teamwork, Patient Safety, Report Writing>", "tip": "<one or two plain-language sentences on how to answer it well>" }
  ]
}

Rules:
- Write questions real interviewers commonly ask for this specific job, at this experience level.
- Behavioral questions are "tell me about a time" or "how would you handle" questions about past experience and judgment. Technical questions test the knowledge, skills, tools, rules and situations specific to this job.
- For senior level, include leadership, judgment and responsibility questions. For entry level, focus on willingness to learn, reliability and basics.
- If a company is named, include one question about why the candidate wants to work there.
- Use plain, everyday language. One question per item, no numbering, no duplicates.
- Tips must be practical and short. For "tell me about a time" questions, remind them to use a real example with the situation, what they did, and the result.`;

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

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    return json({ error: "no_key", message: "AI isn't set up yet. See the Settings page." }, 503);
  }
  const blocked = checkAiAccess(request);
  if (blocked) return blocked;

  let body: QuestionsRequest;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request", message: "The request couldn't be read." }, 400);
  }

  const jobTitle = clean(body.jobTitle, 80);
  const company = clean(body.company, 80);
  const level = LEVELS.includes(body.level ?? "") ? body.level! : "Entry Level";
  const type = TYPES.includes(body.type ?? "") ? body.type! : "Mixed";
  const count = Math.min(20, Math.max(1, Math.round(Number(body.count) || 5)));
  const avoid = Array.isArray(body.avoid)
    ? body.avoid
        .map((q) => clean(q, 200))
        .filter((q) => q && !/^tell me about yourself/i.test(q)) // the opener is always allowed
        .slice(0, 30)
    : [];

  const opener = type === "Technical" ? "" : `\n- The first question must be exactly: Tell me about yourself.`;
  const mix =
    type === "Mixed" ? "about half behavioral and half technical" : type === "Behavioral" ? "behavioral" : "technical";

  const userMessage = [
    `Write ${count} ${mix} interview questions.`,
    `Job title: ${jobTitle || "(not given; keep the questions general but realistic)"}`,
    company ? `Company: ${company}` : "",
    `Experience level: ${level}`,
    opener ? `Also:${opener}` : "",
    avoid.length ? `Do not repeat these questions, or close rewordings of them:\n${avoid.map((q) => `- ${q}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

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
        max_tokens: 3500,
        temperature: 0.8,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userMessage }],
      }),
    });
  } catch {
    return json({ error: "network", message: "Couldn't reach the AI service." }, 502);
  }

  if (!apiResponse.ok) {
    const status = apiResponse.status;
    const detail = await apiResponse.text().catch(() => "");
    return json({ error: "api_error", status, message: aiErrorMessage(status, detail) }, 502);
  }

  const data = (await apiResponse.json()) as { content?: { type: string; text?: string }[] };
  const text = (data.content ?? [])
    .filter((c) => c.type === "text" && c.text)
    .map((c) => c.text)
    .join("\n");
  const parsed = extractJson(text);
  const raw = Array.isArray(parsed?.questions) ? (parsed!.questions as unknown[]) : [];

  // Tidy up, drop blanks and duplicates, and keep to the number asked for.
  const seen = new Set<string>();
  const questions = raw
    .map((q) => {
      const item = (q && typeof q === "object" ? q : {}) as Record<string, unknown>;
      return {
        text: clean(item.text, 300),
        category: clean(item.category, 40) || "General",
        tip: clean(item.tip, 400) || "Answer with a specific, real example from your own experience.",
      };
    })
    .filter((q) => {
      const key = q.text.toLowerCase();
      if (!q.text || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, count);

  if (questions.length === 0) {
    return json({ error: "bad_reply", message: "The AI's reply couldn't be read." }, 502);
  }
  return json({ questions });
}
