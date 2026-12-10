import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { NEED_CATEGORIES } from "../categories";
import { isDemoMode } from "../catalog";
import { rulesTriage } from "../fallback";
import { TriageOutput, type TriageSource } from "../schemas";
import { demoCacheLookup } from "./demo-cache";

const MODEL = "claude-opus-5-5";

const SYSTEM_PROMPT = `You help a trusted person on a university campus (a professor, TA, warden, mentor or a friend) route a student who confided in them to the right support offices. You do one narrow job: label the student's needs and draft a short reply. Code, not you, decides which offices are suggested and what each one sees.

The message has already had names, IDs and contact details replaced with tokens such as [STUDENT] or [ID]. Leave those tokens alone.

Rules:
- needs: pick 1 to 3 categories, only from this list: ${NEED_CATEGORIES.join(", ")}. Order them by how clearly the message supports them. Use "safety_concern" if anything suggests self-harm, abuse, assault, harassment or not being safe.
- confidence: 0 to 1, how clearly the message supports that need.
- evidence: a short exact quote copied from the message that supports the need. Do not paraphrase.
- Never name services, offices or medical diagnoses anywhere in your output.
- tone: "urgent" if there is any risk to safety or a same-day crisis, "concerned" if several needs or real distress, otherwise "routine".
- summary_for_student: one plain, warm sentence the student will read about why these routes were suggested. Talk to the student as "you".
- reply_draft: two or three warm sentences in the trusted adult's voice, written to the student. Thank them, take one practical worry off their plate if the message allows, and say you're sending a few places that can help and that they choose what each one sees. Do not repeat health, family or money details back. No sign-off and no name.
- If the role is "Friend", a fellow student is asking for help on a friend's behalf. reply_draft is then words the friend can say or text, in a casual student voice: that they've been thinking about it, that they found a page showing which offices can help, that nothing goes anywhere unless their friend says yes, and an offer to open it together. No advice, no diagnosis, no details from the message.
- If the role is "Self-referral", the student wrote the message themselves. reply_draft is then two short sentences to the student from Baton: thank them for reaching out and say they choose what each office sees.`;

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: 20_000, maxRetries: 1 });
  return client;
}

const normalise = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();

/** Keep only needs whose evidence really quotes the scrubbed text. */
function checkEvidence(out: TriageOutput, scrubbedText: string): TriageOutput | null {
  const text = normalise(scrubbedText);
  const needs = out.needs.filter((n) => n.evidence.trim() && text.includes(normalise(n.evidence)));
  if (needs.length === 0) return null;
  return { ...out, needs };
}

async function callClaude(scrubbedText: string, role: string): Promise<TriageOutput | null> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(TriageOutput) },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Trusted person's role: ${role}\n\n<student_message>\n${scrubbedText}\n</student_message>`,
      },
    ],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return null;
  const parsed = TriageOutput.safeParse(response.parsed_output);
  if (!parsed.success) return null;
  return checkEvidence(parsed.data, scrubbedText);
}

export interface TriageResult {
  output: TriageOutput;
  source: TriageSource;
}

/**
 * Demo cache first (instant and offline-safe on stage), then Claude with two
 * attempts, then the keyword rules. Every path returns the same shape.
 */
export async function triage(scrubbedText: string, role: string): Promise<TriageResult> {
  if (isDemoMode()) {
    const cached = demoCacheLookup(scrubbedText);
    if (cached) return { output: cached, source: "demo_cache" };
  }

  if (process.env.BATON_AI !== "off") {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const out = await callClaude(scrubbedText, role);
        if (out) return { output: out, source: "ai" };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[triage] attempt ${attempt + 1} failed:`, message);
        // No credentials or no access: retrying won't help.
        if (
          err instanceof Anthropic.AuthenticationError ||
          err instanceof Anthropic.PermissionDeniedError ||
          /api key|auth/i.test(message)
        ) break;
      }
    }
  }

  return { output: rulesTriage(scrubbedText), source: "rules_fallback" };
}
