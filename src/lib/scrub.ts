/**
 * Identifier scrub. Runs in the browser before any network call.
 * Removes names, roll numbers, emails, phone numbers and links. It does NOT remove
 * health or family context, which is why the UI never claims "zero personal data".
 */

export type ScrubKind = "name" | "id" | "email" | "phone" | "link";

export type ScrubSegment =
  | { text: string; kind?: undefined; token?: undefined }
  | { text: string; kind: ScrubKind; token: string };

export interface ScrubResult {
  segments: ScrubSegment[];
  scrubbed: string;
  removed: number;
}

/** Demo roster. In production this comes from the institution's class list, in the browser only. */
export const DEMO_ROSTER_FIRST = [
  "Riya", "Arjun", "Sana", "Aarav", "Ananya", "Priya", "Rahul", "Rohan", "Sneha", "Karan",
  "Neha", "Vikram", "Aditya", "Ishaan", "Kavya", "Meera", "Nikhil", "Pooja", "Rajesh", "Sakshi",
  "Tanvi", "Varun", "Yash", "Zoya", "Aisha", "Farhan", "Divya", "Harsh", "Kabir", "Lakshmi",
  "Manish", "Nisha",
];
export const DEMO_ROSTER_LAST = [
  "Mehta", "Sharma", "Verma", "Iyer", "Nair", "Reddy", "Patel", "Gupta", "Singh", "Khan",
  "Joshi", "Kulkarni", "Banerjee", "Chatterjee", "Menon", "Pillai",
];

/** Capitalised words that follow a greeting or sign-off but are not names. */
const NOT_NAMES = new Set([
  "Ma'am", "Ma’am", "Mam", "Madam", "Sir", "Miss", "Professor", "Prof", "Dr", "Teacher",
  "Sorry", "Thanks", "Thank", "Regards", "Please", "Also", "And", "But", "The", "This", "That",
  "Just", "Really", "Very", "Sorry", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
  "Saturday", "Sunday", "Today", "Tomorrow", "Everyone", "All", "Team", "Bhaiya", "Didi", "Ji",
]);

const TOKENS: Record<ScrubKind, string> = {
  name: "[NAME]",
  id: "[ID]",
  email: "[EMAIL]",
  phone: "[PHONE]",
  link: "[LINK]",
};

interface Hit {
  start: number;
  end: number;
  kind: ScrubKind;
  token: string;
}

const NAME_WORD = "[A-Z][a-z]+";

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const rosterRe = new RegExp(
  `\\b(?:${[...DEMO_ROSTER_FIRST, ...DEMO_ROSTER_LAST].map(escapeRe).join("|")})\\b`,
  "g",
);

function collect(text: string): Hit[] {
  const hits: Hit[] = [];
  const add = (start: number, end: number, kind: ScrubKind, token = TOKENS[kind]) =>
    hits.push({ start, end, kind, token });

  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) {
    add(m.index, m.index + m[0].length, "email");
  }
  for (const m of text.matchAll(/\bhttps?:\/\/\S+|\bwww\.\S+/gi)) {
    add(m.index, m.index + m[0].length, "link");
  }
  // Roll numbers such as 22BCE1043, plus generic long alphanumeric IDs.
  for (const m of text.matchAll(/\b\d{2}[A-Za-z]{2,4}\d{3,5}\b/g)) {
    add(m.index, m.index + m[0].length, "id");
  }
  // Phone numbers: at least 10 digits, allowing spaces, dashes and a +91 prefix.
  for (const m of text.matchAll(/(?:\+\d{1,3}[\s-]?)?\(?\d[\d\s()-]{8,}\d/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 13) add(m.index, m.index + m[0].length, "phone");
  }
  // Roster names. Student names become [STUDENT].
  for (const m of text.matchAll(rosterRe)) {
    add(m.index, m.index + m[0].length, "name", "[STUDENT]");
  }
  // Heuristics: names after a greeting, a self-introduction, or a sign-off.
  const contextual = [
    new RegExp(`\\b(?:Hi|Hello|Hey|Dear)\\s+(?:(?:Prof|Professor|Dr|Mr|Ms|Mrs)\\.?\\s+)?(${NAME_WORD})`, "g"),
    new RegExp(`\\b(?:[Ii]t[’']s|[Tt]his is|I am|I[’']m|[Mm]y name is)\\s+(${NAME_WORD}(?:\\s+${NAME_WORD})?)`, "g"),
    new RegExp(`(?:[–—]|\\s-|(?:[Rr]egards|[Tt]hanks|[Tt]hank you|[Cc]heers|[Ss]incerely|[Yy]ours)[,!.]?)\\s*(${NAME_WORD}(?:\\s+${NAME_WORD})?)`, "g"),
  ];
  for (const re of contextual) {
    for (const m of text.matchAll(re)) {
      const name = m[1];
      // Keep only the leading run of words that are not honorifics or common words.
      const kept: string[] = [];
      for (const w of name.split(/\s+/)) {
        if (NOT_NAMES.has(w)) break;
        kept.push(w);
      }
      if (kept.length === 0) continue;
      const start = m.index + m[0].lastIndexOf(name);
      add(start, start + kept.join(" ").length, "name");
    }
  }
  return hits;
}

/** Resolve overlaps: earliest start wins, then the longest span. */
function resolve(hits: Hit[]): Hit[] {
  const sorted = [...hits].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Hit[] = [];
  for (const h of sorted) {
    const last = out[out.length - 1];
    if (last && h.start < last.end) {
      if (h.end > last.end) last.end = h.end;
      continue;
    }
    out.push({ ...h });
  }
  return out;
}

export function scrub(text: string): ScrubResult {
  const hits = resolve(collect(text));
  const segments: ScrubSegment[] = [];
  let cursor = 0;
  for (const h of hits) {
    if (h.start > cursor) segments.push({ text: text.slice(cursor, h.start) });
    segments.push({ text: text.slice(h.start, h.end), kind: h.kind, token: h.token });
    cursor = h.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  const scrubbed = segments.map((s) => (s.kind ? s.token : s.text)).join("");
  return { segments, scrubbed, removed: hits.length };
}
