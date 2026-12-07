// AI resume reading, and interview questions written from a resume (and, optionally, a job posting).
// Runs on the app's server side only, so the API key is never sent to the browser.

import { normalizeAiResume } from "@/lib/resume";
import { aiErrorMessage, checkAiAccess } from "@/lib/aiAccess";

const DEFAULT_MODEL = "claude-haiku-4-5";
const MAX_RESUME = 20000;
const MAX_POSTING = 12000;

interface ResumeRequest {
  mode?: "read" | "questions";
  resume?: string;
  posting?: string;
  jobTitle?: string;
  count?: number;
  avoid?: string[];
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

// Keeps line breaks (resumes and postings need them), just trims extra blank space.
function cleanBlock(value: unknown, max: number) {
  return typeof value === "string"
    ? value
        .replace(/\r/g, "")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, max)
    : "";
}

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

const READ_PROMPT = `You read resumes carefully and pull out the facts, whatever the layout.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{
  "jobs": [ { "title": "<job title>", "company": "<employer, and city/state only if no employer name>", "dates": "<dates as written, e.g. 2015 - Present>" } ],
  "skills": ["<short skill, 1 to 5 words>"],
  "certifications": ["<certification or license>"],
  "education": ["<degree, diploma or school, with year if given>"],
  "awards": ["<award, honor or commendation>"]
}

Rules:
- Jobs go most recent first. Military service counts as a job. If one employer lists several positions, list each position as its own job.
- Use only what the resume says. Never invent a job, date, skill or award. Use an empty string or an empty list when something isn't there.
- Skills: up to 15, the ones that matter most for work, as short phrases. Include skills that are clearly shown in the job descriptions even if there is no skills section.
- Do not put the person's name, address, phone or email anywhere.`;

const QUESTIONS_PROMPT = `You are an experienced hiring manager preparing to interview a candidate. You have their resume, and sometimes the job posting they are applying for.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{
  "questions": [
    { "text": "<the question, as an interviewer would ask it>", "category": "<2 or 3 word topic>", "tip": "<one or two plain-language sentences on how this candidate could answer well>" }
  ]
}

Rules:
- The first question must be exactly: Walk me through your resume.
- Ask about this person's real jobs, duties and accomplishments by name (for example "In your role as X at Y, ..."). Mix "tell me about a time" questions with questions about what they did and what they learned.
- If a job posting is given: most questions should be about the duties and requirements in the posting. Include questions on requirements where the resume shows little or no direct experience, asked fairly and politely, the way a real interviewer would. Include one question on why they want this job.
- If no posting is given: focus on the resume, plus common questions for the kind of work they do.
- Tips should point the candidate to something on their own resume they could use as an example, when there is one. For "tell me about a time" questions, remind them to give the situation, what they did, and the result.
- Use plain, everyday language. One question per item, no numbering, no duplicates.
- Never mention the person's name, address, phone or email.`;

async function askClaude(apiKey: string, system: string, user: string, maxTokens: number, temperature: number) {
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
        max_tokens: maxTokens,
        temperature,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
  } catch {
    return { error: "Couldn't reach the AI service. Check your internet connection." };
  }
  if (!apiResponse.ok) {
    const status = apiResponse.status;
    const detail = await apiResponse.text().catch(() => "");
    return { error: aiErrorMessage(status, detail) };
  }
  const data = (await apiResponse.json().catch(() => ({}))) as { content?: { type: string; text?: string }[] };
  const text = (data.content ?? [])
    .filter((c) => c.type === "text" && c.text)
    .map((c) => c.text)
    .join("\n");
  const parsed = extractJson(text);
  return parsed ? { data: parsed } : { error: "The AI's reply couldn't be read." };
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    return json({ error: "no_key", message: "AI isn't set up yet. See the Settings page." }, 503);
  }
  const blocked = checkAiAccess(request);
  if (blocked) return blocked;

  let body: ResumeRequest;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request", message: "The request couldn't be read." }, 400);
  }

  const resume = cleanBlock(body.resume, MAX_RESUME);
  if (resume.length < 30) {
    return json({ error: "no_resume", message: "Add your resume first." }, 400);
  }

  // ---------- Read the resume ----------
  if (body.mode === "read") {
    const result = await askClaude(apiKey, READ_PROMPT, `Resume:\n${resume}`, 2500, 0);
    if (!result.data) return json({ error: "ai_error", message: result.error }, 502);
    const parsed = normalizeAiResume(result.data);
    if (!parsed.jobs.length && !parsed.skills.length && !parsed.education.length) {
      return json({ error: "empty", message: "The AI couldn't find jobs or skills in that text." }, 502);
    }
    return json({ resume: parsed });
  }

  // ---------- Write questions ----------
  const posting = cleanBlock(body.posting, MAX_POSTING);
  const jobTitle = clean(body.jobTitle, 100);
  const count = Math.min(20, Math.max(1, Math.round(Number(body.count) || 10)));
  const avoid = Array.isArray(body.avoid)
    ? body.avoid
        .map((q) => clean(q, 200))
        .filter((q) => q && !/^walk me through your resume/i.test(q)) // the opener is always allowed
        .slice(0, 30)
    : [];

  const userMessage = [
    `Write ${count} interview questions for this candidate.`,
    jobTitle ? `The job they are applying for: ${jobTitle}` : "",
    `Resume:\n${resume}`,
    posting ? `Job posting:\n${posting}` : "No job posting was given.",
    avoid.length ? `Do not repeat these questions, or close rewordings of them:\n${avoid.map((q) => `- ${q}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await askClaude(apiKey, QUESTIONS_PROMPT, userMessage, 3500, 0.8);
  if (!result.data) return json({ error: "ai_error", message: result.error }, 502);

  const raw = Array.isArray(result.data.questions) ? (result.data.questions as unknown[]) : [];
  const seen = new Set<string>();
  const questions = raw
    .map((q) => {
      const item = (q && typeof q === "object" ? q : {}) as Record<string, unknown>;
      return {
        text: clean(item.text, 300),
        category: clean(item.category, 40) || "Your Experience",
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
