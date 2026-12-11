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
  // Indirect warning signs. Students rarely say the explicit words; a false
  // alarm only shows the card, a miss can cost a life, so err wide.
  "can't do this anymore", "cant do this anymore", "can't go on", "cant go on",
  "can't take it anymore", "cant take it anymore", "can't take this anymore",
  "want to disappear", "wanna disappear", "just disappear", "better off without me",
  "better without me", "no point in living", "no point living", "don't see the point",
  "dont see the point", "nothing to live for", "not worth living", "life isn't worth",
  "life is not worth", "end everything", "sleep forever", "never wake up",
  "giving up on life", "give up on life", "tired of living", "say goodbye to everyone",
  "won't be around", "wont be around", "burden to everyone", "burden on everyone",
  // Hindi and Hinglish transliterations
  "marna chahta", "marna chahti", "mar jaana chahta", "mar jana chahta", "mar jaungi",
  "mar jaunga", "jeena nahi", "jeene ka mann nahi", "jine ka mann nahi", "khudkushi",
  "aatmahatya", "atmahatya", "ghar pe safe nahi", "ghar par safe nahi", "mujhe maarta",
  "mujhe marta hai", "mujhe peet",
  "sab khatam kar", "sab khatam karna", "jeene ka koi matlab nahi", "jine ka koi matlab nahi",
  "zindagi se thak", "gayab ho jana", "gayab hona hai", "ab aur nahi hota", "ab nahi hota mujhse",
  "jee nahi sakta", "jee nahi sakti", "sabko mujhse chhutkara",
  // Devanagari
  "आत्महत्या", "मरना चाहता", "मरना चाहती", "जीना नहीं", "जीने का मन नहीं", "खुदकुशी",
  "सब खत्म कर", "जीने का कोई मतलब नहीं", "ज़िंदगी से थक", "जिंदगी से थक", "गायब हो जाना",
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
