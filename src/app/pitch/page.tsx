"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BatonMark } from "@/components/ui";
import survey from "@/data/survey.json";

/**
 * The six pitch slides, served by the app itself so they work offline on stage.
 * Arrow keys, space or click to move. Slide 3 is the live demo.
 */
const SLIDES: { title: string; render: () => ReactNode }[] = [
  { title: "Who students tell first", render: () => <SurveySlide /> },
  { title: "Wrong doors", render: () => <InsightSlide /> },
  { title: "Live demo", render: () => <DemoSlide /> },
  { title: "Trust by design", render: () => <TrustSlide /> },
  { title: "Impact", render: () => <ImpactSlide /> },
  { title: "Close", render: () => <CloseSlide /> },
];

export default function PitchPage() {
  const [i, setI] = useState(0);
  const go = useCallback((d: number) => setI((x) => Math.min(SLIDES.length - 1, Math.max(0, x + d))), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) go(1);
      else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) go(-1);
      else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(SLIDES.length - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-paper">
      <main
        className="flex flex-1 items-center justify-center px-[6vw] py-[5vh]"
        aria-roledescription="slide"
        aria-label={`${i + 1} of ${SLIDES.length}: ${SLIDES[i].title}`}
      >
        <div key={i} className="animate-arrive w-full max-w-[1400px]">
          {SLIDES[i].render()}
        </div>
      </main>
      <footer className="flex items-center justify-between px-6 pb-4 text-sm text-muted">
        <span className="flex items-center gap-2 font-semibold text-ink">
          <BatonMark size={18} /> Baton
        </span>
        <span className="flex items-center gap-2">
          <button className="rounded-lg px-3 py-1 hover:bg-card disabled:opacity-30" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous slide">
            ←
          </button>
          <span aria-live="polite">
            {i + 1} / {SLIDES.length}
          </span>
          <button
            className="rounded-lg px-3 py-1 hover:bg-card disabled:opacity-30"
            onClick={() => go(1)}
            disabled={i === SLIDES.length - 1}
            aria-label="Next slide"
          >
            →
          </button>
        </span>
      </footer>
    </div>
  );
}

function H({ children }: { children: ReactNode }) {
  return <h1 className="text-[clamp(2rem,4.2vw,4.5rem)] font-bold leading-[1.05] tracking-tight">{children}</h1>;
}

function SurveySlide() {
  const data = survey.results;
  const max = Math.max(1, ...data.map((d) => d.pct));
  const highlight = data.find((d) => d.label === survey.highlight);
  const empty = data.every((d) => d.pct === 0);
  return (
    <div className="grid items-center gap-[4vw] lg:grid-cols-[1fr_1.3fr]">
      <div>
        <H>
          We asked {survey.placeholder ? "[N]" : survey.respondents} students who they told first.
        </H>
        <p className="mt-6 text-[clamp(1.2rem,2vw,2rem)] leading-snug text-muted">
          Only{" "}
          <span className="font-bold text-accent">{survey.placeholder ? "[x]" : `${highlight?.pct ?? 0}`}%</span> said a
          support office.
        </p>
        <p className="mt-3 text-[clamp(1.2rem,2vw,2rem)] leading-snug text-muted">
          <span className="font-bold text-ink">
            {survey.placeholder || survey.retells.pct === null ? "[y]" : survey.retells.pct}%
          </span>{" "}
          explained it to three or more people, or never got it sorted.
        </p>
      </div>
      <figure>
        <figcaption className="mb-4 text-[clamp(0.9rem,1.2vw,1.2rem)] font-semibold">
          {survey.question} <span className="font-normal text-muted">(% of respondents)</span>
        </figcaption>
        <ul className="space-y-2.5" aria-hidden>
          {data.map((d) => {
            const hl = d.label === survey.highlight;
            return (
              <li key={d.label} className="group grid grid-cols-[minmax(10rem,19rem)_1fr] items-center gap-3" title={`${d.label}: ${d.pct}%`}>
                <span className={`text-right text-[clamp(0.85rem,1.15vw,1.15rem)] ${hl ? "font-bold" : "text-muted"}`}>{d.label}</span>
                <span className="flex items-center gap-2">
                  <span
                    className={`h-[clamp(1.1rem,2.2vh,1.6rem)] rounded-r-[4px] transition-[filter] group-hover:brightness-90 ${hl ? "bg-accent" : "bg-[#c9c2b8]"}`}
                    style={{ width: `${(d.pct / max) * 85}%`, minWidth: d.pct > 0 ? 4 : 0 }}
                  />
                  <span className={`text-[clamp(0.85rem,1.15vw,1.15rem)] tabular-nums ${hl ? "font-bold" : "text-muted"}`}>
                    {empty ? "–" : `${d.pct}%`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <table className="sr-only">
          <caption>{survey.question}</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <th scope="row">{d.label}</th>
                <td>{d.pct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        {survey.placeholder && (
          <p className="mt-4 rounded-lg border-2 border-dashed border-warn bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
            Placeholder: no survey data yet. Put the real results in src/data/survey.json.
          </p>
        )}
      </figure>
    </div>
  );
}

function InsightSlide() {
  const people = [
    { icon: "🧑‍🤝‍🧑", label: "Friend" },
    { icon: "👩‍🏫", label: "Professor" },
    { icon: "🛏️", label: "Warden" },
    { icon: "💬", label: "Counsellor" },
  ];
  return (
    <div className="text-center">
      <div className="mb-[6vh] flex justify-center gap-[5vw]">
        {people.map((p) => (
          <div key={p.label} className="flex flex-col items-center gap-3">
            <span aria-hidden className="flex h-[12vh] w-[12vh] items-center justify-center rounded-full bg-card text-[6vh] shadow-sm ring-1 ring-line">
              {p.icon}
            </span>
            <span className="text-[clamp(1rem,1.5vw,1.5rem)] font-medium">{p.label}</span>
          </div>
        ))}
      </div>
      <H>
        Every one of these people is a wrong door.
        <br />
        <span className="text-accent">Baton makes them a right one.</span>
      </H>
      <p className="mx-auto mt-[5vh] max-w-4xl text-[clamp(1rem,1.6vw,1.6rem)] leading-snug text-muted">
        Many campuses hand staff a printed “Red Folder”: recognise, respond, refer.{" "}
        <span className="font-semibold text-ink">Baton is the Red Folder that acts.</span>
      </p>
    </div>
  );
}

function DemoSlide() {
  return (
    <div className="text-center">
      <H>Live demo</H>
      <p className="mt-4 text-[clamp(1.1rem,1.8vw,1.8rem)] text-muted">One message. 20 seconds. Three offices, three different briefs.</p>
      <p className="mt-2 text-[clamp(1rem,1.4vw,1.4rem)] text-muted">A professor starts it here. A worried friend can start one too.</p>
      <div className="mt-[5vh] flex flex-wrap justify-center gap-4 text-lg">
        <Link href="/staff" target="_blank" className="rounded-xl bg-accent px-6 py-3 font-semibold text-white">
          Open staff screen
        </Link>
        <Link href="/friend" target="_blank" className="rounded-xl border border-line bg-card px-6 py-3 font-semibold">
          Open friend screen
        </Link>
        <Link href="/office/demo" target="_blank" className="rounded-xl border border-line bg-card px-6 py-3 font-semibold">
          Open office view
        </Link>
      </div>
    </div>
  );
}

function TrustSlide() {
  const badges = [
    { title: "Scrubbed in the browser", body: "Names, IDs and contacts are removed before AI. Tag mode sends no text at all." },
    { title: "Crisis gate first", body: "A keyword check shows the crisis card in milliseconds. The AI never decides it." },
    { title: "Student decides last", body: "No office sees anything until the student taps Approve, and they can say no." },
    { title: "Shields per office", body: "Confidential, limited sharing or academic record, shown before approval." },
  ];
  return (
    <div>
      <H>
        The AI labels needs. Code decides who sees what.{" "}
        <span className="text-accent">The student decides last.</span>
      </H>
      <div className="mt-[5vh] grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {badges.map((b) => (
          <div key={b.title} className="rounded-2xl border border-line bg-card p-5 shadow-sm">
            <p className="text-[clamp(1.1rem,1.5vw,1.5rem)] font-bold">{b.title}</p>
            <p className="mt-2 text-[clamp(0.9rem,1.1vw,1.15rem)] text-muted">{b.body}</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">
        The AI runs on a commercial API that doesn't train on our inputs by default. Designed for data minimisation and
        consent, with India's Digital Personal Data Protection Act 2023 in mind. Not a compliance claim.
      </p>
    </div>
  );
}

function ImpactSlide() {
  const metrics = [
    {
      k: "Time to a booked slot",
      v: "In a study of 2,690 referrals, warm handoffs alone didn't raise attendance. A shorter wait to the appointment did. Baton books it in the moment.",
    },
    { k: "Retell count", v: "How many times the student has to explain it again" },
    { k: "Loop-closure rate", v: "Share of referrals that reach Connected" },
  ];
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <H>What we'll measure in a pilot</H>
        <Link href="/impact" target="_blank" className="rounded-xl border border-line bg-card px-5 py-2.5 text-lg font-semibold text-accent">
          See it live →
        </Link>
      </div>
      <div className="mt-[5vh] grid gap-5 lg:grid-cols-3">
        {metrics.map((m, n) => (
          <div key={m.k} className="rounded-2xl border border-line bg-card p-6 shadow-sm">
            <p className="text-[clamp(2rem,3.5vw,3.5rem)] font-bold text-accent">{n + 1}</p>
            <p className="text-[clamp(1.2rem,1.8vw,1.9rem)] font-bold">{m.k}</p>
            <p className="mt-2 text-[clamp(0.95rem,1.2vw,1.25rem)] text-muted">{m.v}</p>
          </div>
        ))}
      </div>
      <p className="mt-[4vh] rounded-2xl bg-accent-soft px-6 py-4 text-[clamp(1rem,1.4vw,1.45rem)] leading-snug">
        <span className="font-bold text-accent">Why now:</span> the Supreme Court's 2025 Sukdeb Saha guidelines require
        written referral protocols, and staff training on referral at least twice a year.{" "}
        <span className="font-semibold">Baton is that protocol as a 20-second tool.</span>
      </p>
    </div>
  );
}

function CloseSlide() {
  return (
    <div className="text-center">
      <div className="flex justify-center">
        <BatonMark size={96} />
      </div>
      <p className="mt-4 text-[clamp(3rem,7vw,7rem)] font-bold tracking-tight">Baton</p>
      <H>
        A professor, a warden, a friend.
        <br />
        <span className="text-accent">Baton turns each of them into a right front door.</span>
      </H>
      <p className="mt-[5vh] text-[clamp(1rem,1.6vw,1.6rem)] text-muted">Team 80</p>
    </div>
  );
}
