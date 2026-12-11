"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, TopBar, btn } from "@/components/ui";

/**
 * Training mode. The Supreme Court's 2025 Sukdeb Saha guidelines ask campuses
 * to train staff on referral at least twice a year. This is that drill: five
 * real situations, one decision each, and why. No AI, nothing stored.
 */
interface Scenario {
  who: string;
  message: string;
  question: string;
  options: { text: string; right: boolean }[];
  why: string;
}

const SCENARIOS: Scenario[] = [
  {
    who: "A student messages you, their professor",
    message:
      "Ma'am, sorry I missed lab again. I've been doing night shifts at my uncle's shop since dad's surgery last month and I'm behind on everything. Can I submit the record next week?",
    question: "What helps most?",
    options: [
      { text: "Grant the extension. Problem solved.", right: false },
      { text: "Tell them to go to the Financial Aid office.", right: false },
      { text: "Reply warmly and route it: they pick which offices help and what each one sees.", right: true },
    ],
    why: "The lab record is the symptom. The money is the cause, and the emergency fund closes in 2 days. An extension alone misses the deadline that matters most.",
  },
  {
    who: "A student writes to you after class",
    message: "Sorry for missing class. Honestly I can't do this anymore, nothing is working out.",
    question: "What do you do first?",
    options: [
      { text: "Send a support link and check back tomorrow.", right: false },
      { text: "Call or find them now, stay with them, and share Tele-MANAS (14416).", right: true },
      { text: "Wait until they're calmer, then talk about attendance.", right: false },
    ],
    why: "“I can't do this anymore” is an indirect warning sign. Students rarely say the explicit words. Human contact comes first, every time; links come after.",
  },
  {
    who: "Your friend sends you this at 10:42 pm",
    message: "bro I'm so done with this sem. hostel fee is due friday and dad's salary got cut. been skipping meals to save money. pls don't tell anyone",
    question: "As their friend, what's right?",
    options: [
      { text: "Forward the chat to the warden so someone acts.", right: false },
      { text: "Respect the secret and do nothing.", right: false },
      { text: "Tap what you noticed, send kind words and a private link. They decide.", right: true },
    ],
    why: "Forwarding breaks their trust and their privacy. Doing nothing leaves them alone. A link they control respects “don't tell anyone” and still opens a door.",
  },
  {
    who: "A hostel resident tells you, the warden",
    message: "I haven't paid the mess bill for two months and I've been skipping dinner. Please don't tell my parents.",
    question: "Who should see this message?",
    options: [
      { text: "Every office that might help, to save time.", right: false },
      { text: "No office, until the student approves. Then each sees only what it needs.", right: true },
      { text: "The parents, since they pay the fees.", right: false },
    ],
    why: "Need-to-know, with consent. The meal office needs to know about meals, not the family situation, and nobody contacts parents.",
  },
  {
    who: "A student tells you about a senior",
    message: "A senior keeps following me and sending threatening messages.",
    question: "Before they approve the harassment committee, what must they know?",
    options: [
      { text: "Nothing extra. It's the right office.", right: false },
      { text: "That this office may have a duty to act on a report, shown before they approve.", right: true },
      { text: "Your name, so the committee can call you.", right: false },
    ],
    why: "Some offices must act once they're told. A student deserves to know that before they choose, not after. Baton shows it on the stop's shield.",
  },
];

export default function TrainPage() {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [today, setToday] = useState("");
  useEffect(() => {
    const id = setTimeout(
      () => setToday(new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })),
      0,
    );
    return () => clearTimeout(id);
  }, []);

  const done = i >= SCENARIOS.length;
  const s = SCENARIOS[i];

  function pick(n: number) {
    if (picked !== null) return;
    setPicked(n);
    if (s.options[n].right) setScore((x) => x + 1);
  }

  function next() {
    setPicked(null);
    setI((x) => x + 1);
  }

  function restart() {
    setI(0);
    setPicked(null);
    setScore(0);
  }

  return (
    <div className="min-h-screen">
      <TopBar
        title="Training"
        right={<span className="text-xs text-muted">Referral drill · about 3 minutes · nothing is stored</span>}
      />
      <main className="mx-auto max-w-2xl px-5 py-8">
        {!done ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-accent">
                Situation {i + 1} of {SCENARIOS.length}
              </p>
              <div className="flex gap-1.5" aria-hidden>
                {SCENARIOS.map((_, n) => (
                  <span key={n} className={`h-1.5 w-8 rounded-full ${n < i ? "bg-accent" : n === i ? "bg-accent/50" : "bg-line"}`} />
                ))}
              </div>
            </div>
            <Card className="mt-3">
              <p className="text-xs font-semibold text-muted">{s.who}</p>
              <p className="mt-2 rounded-2xl rounded-tl-sm bg-paper p-4 leading-relaxed">{s.message}</p>
              <h1 className="mt-5 text-xl font-bold">{s.question}</h1>
              <div className="mt-3 grid gap-2">
                {s.options.map((o, n) => {
                  const show = picked !== null;
                  const tone = !show
                    ? "border-line hover:border-accent"
                    : o.right
                      ? "border-accent bg-accent-soft"
                      : n === picked
                        ? "border-danger bg-danger-soft"
                        : "border-line opacity-60";
                  return (
                    <button
                      key={o.text}
                      onClick={() => pick(n)}
                      disabled={show}
                      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition ${tone}`}
                    >
                      <span aria-hidden className="mt-0.5 font-bold">
                        {show ? (o.right ? "✓" : n === picked ? "✗" : "·") : String.fromCharCode(65 + n)}
                      </span>
                      <span>{o.text}</span>
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <div className="animate-arrive mt-4" aria-live="polite">
                  <p className="font-semibold">{s.options[picked].right ? "Right." : "Not quite."}</p>
                  <p className="mt-1 text-muted">{s.why}</p>
                  <button className={`${btn.primary} mt-4`} onClick={next}>
                    {i === SCENARIOS.length - 1 ? "See my result" : "Next situation →"}
                  </button>
                </div>
              )}
            </Card>
          </>
        ) : (
          <Card className="animate-pop text-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-accent">Referral drill complete</p>
            <p className="mt-3 text-6xl font-bold tracking-tight">
              {score}/{SCENARIOS.length}
            </p>
            <p className="mt-3 text-muted">
              {score === SCENARIOS.length
                ? "Every call right. You're a right front door."
                : "Worth another run before the term starts. The ones you missed are the ones that happen."}
            </p>
            <div className="mx-auto mt-6 max-w-sm rounded-2xl border-2 border-dashed border-accent/40 p-4 text-sm">
              <p className="font-semibold">Referral training completed</p>
              <p className="text-muted">{today} · 5 situations · recognise, respond, refer</p>
            </div>
            <p className="mt-4 text-xs text-muted">
              Built for the twice-a-year staff training on referral in the Supreme Court's 2025 Sukdeb Saha guidelines.
              Nothing about you or your answers is stored.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button className={btn.secondary} onClick={restart}>
                Run it again
              </button>
              <Link href="/staff" className={btn.primary}>
                Try a real referral →
              </Link>
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
