/**
 * Crisis gate. Deterministic, runs before the AI, and never waits on it.
 * The AI never decides whether the crisis card appears; an AI "safety_concern"
 * label only adds a second net.
 */

const PHRASES: string[] = [
  // English
  "suicide", "suicidal", "kill myself", "killing myself", "end my life", "end it all",
  "don't want to live", "dont want to live", "do not want to live", "want to die",
  "wanna die", "better off dead", "no reason to live", "self harm", "self-harm",
  "hurt myself", "hurting myself", "cut myself", "cutting myself", "overdose",
  "assault", "assaulted", "raped", "rape", "sexually abused", "abused", "abuse",
  "abusing me", "not safe at home", "unsafe at home", "don't feel safe", "dont feel safe",
  "he hits me", "she hits me", "beats me", "beat me up", "threatening me",
  // Hindi and Hinglish transliterations
  "marna chahta", "marna chahti", "mar jaana chahta", "mar jana chahta", "mar jaungi",
  "mar jaunga", "jeena nahi", "jeene ka mann nahi", "jine ka mann nahi", "khudkushi",
  "aatmahatya", "atmahatya", "ghar pe safe nahi", "ghar par safe nahi", "mujhe maarta",
  "mujhe marta hai", "mujhe peet",
  // Devanagari
  "आत्महत्या", "मरना चाहता", "मरना चाहती", "जीना नहीं", "जीने का मन नहीं", "खुदकुशी",
];

function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, " ");
}

const ASCII = /^[\x20-\x7e]+$/;
const matchers = PHRASES.map((p) => {
  const n = normalise(p);
  // Word boundaries for Latin phrases so "rape" doesn't fire on "grapes".
  const re = ASCII.test(n)
    ? new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z])`)
    : null;
  return { phrase: p, test: (t: string) => (re ? re.test(t) : t.includes(n)) };
});

export function crisisMatches(text: string): string[] {
  const t = normalise(text);
  return matchers.filter((m) => m.test(t)).map((m) => m.phrase);
}

export const CRISIS_CONTACTS = {
  campusEmergency: { label: "Campus emergency line (demo)", number: "+91 00000 00000" },
  teleManas: { label: "Tele-MANAS, free and 24×7", number: "14416" },
  steps: [
    "Call the student or stay with them now. Don't send a link and wait.",
    "If anyone is in immediate danger, call the campus emergency line.",
    "Share Tele-MANAS (14416). It is free, confidential and open 24×7.",
    "Tell the Dean of Students office, following your institution's protocol.",
  ],
  friendSteps: [
    "Stay with your friend, or call them now. Don't just send a link and wait.",
    "If they might be in danger right now, call the campus emergency line.",
    "Call Tele-MANAS (14416) together. It is free, confidential and open 24×7.",
    "Tell a warden, professor or counsellor you trust. You don't have to carry this alone.",
  ],
  studentSteps: [
    "If you are in danger right now, call the campus emergency line or go to the nearest person you trust.",
    "Call Tele-MANAS on 14416. It is free, confidential and open 24×7, in English and Hindi.",
    "You can still see your support route below. Nobody is told anything unless you approve it.",
  ],
};
