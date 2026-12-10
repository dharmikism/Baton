import type { NeedCategory } from "./categories";
import { crisisMatches } from "./crisis";
import type { TriageOutput } from "./schemas";

/** Words a friend can say or text. Used whenever the AI didn't write them. */
export const FRIEND_WORDS =
  "Hey, I've been thinking about what you told me. I found a page that shows which offices on campus can actually help, and nothing goes to anyone unless you say yes. Want to open it together? I'm here either way.";

/**
 * Rules fallback. Runs when the AI is unavailable, slow, or fails validation twice.
 * Same output shape as the AI, so everything downstream is identical.
 */
const KEYWORDS: Record<NeedCategory, RegExp[]> = {
  financial_shortfall: [
    /\bmoney\b/, /\bfees?\b/, /\bafford\b/, /\bloan\b/, /\bscholarship\b/, /\bbroke\b/,
    /\bnight shifts?\b/, /\bshifts?\b/, /\bpart[- ]time\b/, /\bjob\b/, /\bbill\b/, /\bdebt\b/,
    /\bhaven'?t paid\b/, /\bcan'?t pay\b/, /₹/, /\brupees\b/,
  ],
  caregiving_or_family: [
    /\b(?:dad|mom|mum|mother|father|parents?|brother|sister|grand(?:ma|pa|mother|father))'?s?\b/,
    /\bfamily\b/, /\blooking after\b/, /\bcaring for\b/, /\bsurgery\b/,
  ],
  attendance_risk: [
    /\bmissed (?:the )?(?:class|classes|lab|labs|lecture|lectures)\b/, /\bmissed lab\b/,
    /\babsent\b/, /\battendance\b/, /\bskipping (?:class|classes|lectures)\b/,
  ],
  academic_deadline: [
    /\bsubmi(?:t|ssion)\b/, /\bdeadline\b/, /\bassignment\b/, /\brecord\b/, /\bexam\b/,
    /\bend[- ]sem\b/, /\bproject\b/, /\bextension\b/, /\bbehind (?:on|in)\b/, /\btutor(?:ing)?\b/,
    /\bdon'?t understand\b/, /\bfail(?:ing)?\b/,
  ],
  physical_health: [
    /\bfever\b/, /\bsick\b/, /\bill\b/, /\binjur(?:y|ed)\b/, /\bpain\b/, /\bdoctor\b/,
    /\bmigraine\b/, /\bfeel weak\b/, /\bhospitali[sz]ed\b/,
  ],
  mental_wellbeing: [
    /\banxious\b/, /\banxiety\b/, /\bstress(?:ed)?\b/, /\boverwhelmed\b/, /\bcan'?t sleep\b/,
    /\bexhausted\b/, /\bpanic\b/, /\bdepressed\b/, /\bcrying\b/, /\bbehind on everything\b/,
    /\blonely\b/, /\bburn(?:t|ed) out\b/,
  ],
  housing: [/\bhostel\b/, /\broom(?:mate)?\b/, /\blandlord\b/, /\brent\b/, /\bplace to stay\b/, /\bevicted\b/],
  food_insecurity: [
    /\bskipping (?:meals|dinner|lunch|breakfast)\b/, /\bhungry\b/, /\bmess bill\b/,
    /\bnot eating\b/, /\bfood\b/,
  ],
  disability_access: [/\bdisabilit(?:y|ies)\b/, /\bdyslexi/, /\badhd\b/, /\bscribe\b/, /\bwheelchair\b/],
  documents_or_visa: [/\bvisa\b/, /\bpassport\b/, /\bfrro\b/, /\bbonafide\b/, /\bcertificate\b/],
  safety_concern: [/\bharass/, /\bstalk/, /\bthreat/, /\bunsafe\b/, /\bnot safe\b/, /\bragging\b/],
  other: [],
};

/** The sentence around a match, so `evidence` always quotes the scrubbed text. */
function quoteAround(text: string, index: number): string {
  const before = text.slice(0, index);
  const start = Math.max(before.lastIndexOf(". "), before.lastIndexOf("? "), before.lastIndexOf("! "));
  const from = start === -1 ? 0 : start + 2;
  const rest = text.slice(index);
  const endRel = rest.search(/[.?!](?:\s|$)/);
  const to = endRel === -1 ? text.length : index + endRel;
  return text.slice(from, to).trim().slice(0, 160);
}

export function rulesTriage(scrubbedText: string): TriageOutput {
  const lower = scrubbedText.toLowerCase().replace(/[’]/g, "'");
  const scored: { category: NeedCategory; hits: number; first: number }[] = [];
  for (const [category, patterns] of Object.entries(KEYWORDS) as [NeedCategory, RegExp[]][]) {
    let hits = 0;
    let first = -1;
    for (const re of patterns) {
      const m = re.exec(lower);
      if (m) {
        hits++;
        if (first === -1 || m.index < first) first = m.index;
      }
    }
    if (hits > 0) scored.push({ category, hits, first });
  }
  scored.sort((a, b) => b.hits - a.hits || a.first - b.first);

  const needs = scored.slice(0, 3).map((s) => ({
    category: s.category,
    confidence: Math.min(0.8, 0.45 + 0.1 * s.hits),
    evidence: quoteAround(scrubbedText, s.first),
  }));

  // A crisis phrase always puts wellbeing support on the route, first.
  const crisis = crisisMatches(scrubbedText);
  if (crisis.length && !needs.some((n) => n.category === "mental_wellbeing" || n.category === "safety_concern")) {
    const at = Math.max(0, lower.indexOf(crisis[0].toLowerCase()));
    needs.unshift({ category: "mental_wellbeing", confidence: 0.9, evidence: quoteAround(scrubbedText, at) });
    needs.splice(3);
  }
  if (needs.length === 0) {
    needs.push({ category: "other", confidence: 0.4, evidence: scrubbedText.slice(0, 120) });
  }

  const urgent = crisis.length > 0 || /\b(urgent|tonight|immediately|right now)\b/.test(lower);
  const tone: TriageOutput["tone"] = urgent ? "urgent" : needs.length >= 2 ? "concerned" : "routine";

  return {
    needs,
    tone,
    summary_for_student:
      "Your message mentioned a few things that campus offices can help with, so these are the closest matches.",
    reply_draft:
      "Thank you for telling me. That sounds like a lot to carry at once. I've found a few offices that can help, starting with the one whose deadline is soonest, and you choose what each of them sees.",
  };
}
