"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { Pipeline } from "@/components/Pipeline";
import { BatonMark, DemoLabel, btn } from "@/components/ui";

/** The three ways in. Each one is somebody a struggling student might talk to. */
const DOORS = [
  {
    href: "/staff",
    icon: "🎓",
    title: "A student told me something",
    note: "For professors, TAs, wardens and mentors. Paste what they said and get the right offices plus a reply, in about 20 seconds.",
    cta: "Help a student",
  },
  {
    href: "/friend",
    icon: "💛",
    title: "My friend is going through something",
    note: "Get words to say and a private link to pass on. It's not a report: nothing reaches an office unless your friend says yes.",
    cta: "Help a friend",
  },
  {
    href: "/self",
    icon: "🌱",
    title: "I'm the one who needs help",
    note: "No login, no name needed. See which offices can help and choose exactly what each one sees.",
    cta: "Find help for me",
  },
];

const SCREENS = [
  { href: "/relay", title: "The Relay", note: "Dark stage view: the baton travels live, offices unlock only when the student approves." },
  { href: "/stage", title: "Stage view", note: "All three screens live on one projector. Start here if mirroring fails." },
  { href: "/inbox/demo", title: "Phone inbox", note: "Second phone. Buzzes when the link arrives." },
  { href: "/office/demo", title: "Office view", note: "Three offices, three different briefs." },
  { href: "/impact", title: "Impact dashboard", note: "Pilot metrics, live. Small counts hidden." },
  { href: "/train", title: "Staff training drill", note: "Five real situations in 3 minutes: the twice-a-year referral training." },
  { href: "/pitch", title: "Pitch slides", note: "Six slides, arrow keys. Slide 1 asks the room live." },
];

export default function Home() {
  const [resetState, setResetState] = useState<"idle" | "done">("idle");
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setOrigin(window.location.origin), 0);
    return () => clearTimeout(id);
  }, []);

  async function reset() {
    await fetch("/api/demo/reset", { method: "POST" });
    setResetState("done");
    setTimeout(() => setResetState("idle"), 1500);
  }

  return (
    <main className="relative w-full overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-gradient-to-b from-accent-soft to-transparent" />
      <div className="mx-auto w-full max-w-5xl px-5 pb-14 pt-12">
        <div className="flex items-center gap-3">
          <BatonMark size={40} />
          <span className="text-3xl font-bold tracking-tight">Baton</span>
        </div>
        <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          When a student is struggling, the first person they tell should be able to help.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Students don't tell the right office. They tell whoever they trust: a professor, a warden, a friend.{" "}
          <span className="font-medium text-accent">Baton turns each of them into a right front door.</span>
        </p>

        <section className="mt-10" aria-labelledby="doors">
          <h2 id="doors" className="text-sm font-semibold uppercase tracking-wide text-muted">
            Who are you?
          </h2>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            {DOORS.map((d) => (
              <Link
                key={d.href}
                href={d.href}
                className="group flex flex-col rounded-3xl border border-line bg-card p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md"
              >
                <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-3xl">
                  {d.icon}
                </span>
                <span className="mt-4 text-xl font-bold leading-snug tracking-tight">{d.title}</span>
                <span className="mt-2 flex-1 text-sm leading-relaxed text-muted">{d.note}</span>
                <span className="mt-5 font-semibold text-accent">
                  {d.cta} <span className="inline-block transition group-hover:translate-x-1">→</span>
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">
            🔒 Names, IDs and contacts are removed before AI · 🙋 the student decides what each office sees · 🆘 crisis
            help shows first, every time
          </p>
        </section>

        <section className="mt-14" aria-labelledby="how">
          <h2 id="how" className="text-sm font-semibold uppercase tracking-wide text-muted">
            How a disclosure travels
          </h2>
          <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-card">
            <Pipeline
              data={{
                phase: "idle",
                tagMode: false,
                removed: null,
                scrubMs: null,
                gateMs: null,
                crisis: false,
                source: null,
                aiMs: null,
                rankMs: null,
                stops: null,
                status: null,
              }}
            />
          </div>
          <p className="mt-2 text-sm text-muted">The AI labels needs. Code decides who sees what. The student decides last.</p>
        </section>

        <section className="mt-14" aria-labelledby="demo">
          <h2 id="demo" className="text-sm font-semibold uppercase tracking-wide text-muted">
            Demo screens
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SCREENS.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-2xl border border-line bg-card p-4 transition hover:border-accent"
              >
                <p className="font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-muted">{s.note}</p>
                <p className="mt-2 font-mono text-xs text-accent">{s.href}</p>
              </Link>
            ))}
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-card p-4">
              {origin && <QrCode value={`${origin}/self`} label="QR code for the self-referral page" size={88} />}
              <div>
                <p className="font-semibold">Poster QR</p>
                <p className="mt-1 text-sm text-muted">Scan with a phone on the same Wi-Fi to self-refer.</p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button className={btn.secondary} onClick={reset}>
              {resetState === "done" ? "Cleared ✓" : "Reset demo data"}
            </button>
            <DemoLabel />
          </div>
        </section>
      </div>
    </main>
  );
}
