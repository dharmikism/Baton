"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { QrCode } from "@/components/QrCode";
import { BatonMark } from "@/components/ui";
import { usePoll } from "@/lib/use-poll";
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
  // No survey yet? Ask the judges instead: their phones fill the chart live.
  return survey.placeholder ? <RoomPollSlide /> : <RealSurveySlide />;
}

function RealSurveySlide() {
  const data = survey.results;
  const highlight = data.find((d) => d.label === survey.highlight);
  return (
    <div className="grid items-center gap-[4vw] lg:grid-cols-[1fr_1.3fr]">
      <div>
        <H>We asked {survey.respondents} students who they told first.</H>
        <p className="mt-6 text-[clamp(1.2rem,2vw,2rem)] leading-snug text-muted">
          Only <span className="font-bold text-accent">{highlight?.pct ?? 0}%</span> said a support office.
        </p>
        {survey.retells.pct !== null && (
          <p className="mt-3 text-[clamp(1.2rem,2vw,2rem)] leading-snug text-muted">
            <span className="font-bold text-ink">{survey.retells.pct}%</span> explained it to three or more people, or
            never got it sorted.
          </p>
        )}
      </div>
      <Bars
        caption={survey.question}
        unit="% of respondents"
        rows={data.map((d) => ({ label: d.label, pct: d.pct, shown: `${d.pct}%` }))}
      />
    </div>
  );
}

/** "Ask the room": judges scan, tap one answer, and watch the chart fill. */
function RoomPollSlide() {
  const { data } = usePoll<{ total: number; results: { label: string; count: number }[] }>("/api/poll", 1000);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setOrigin(window.location.origin), 0);
    return () => clearTimeout(id);
  }, []);
  const total = data?.total ?? 0;
  const rows = (data?.results ?? survey.results.map((r) => ({ label: r.label, count: 0 }))).map((r) => {
    const pct = total ? Math.round((r.count / total) * 100) : 0;
    return { label: r.label, pct, shown: total ? `${pct}%` : "–" };
  });
  const office = rows.find((r) => r.label === survey.highlight);
  return (
    <div className="grid items-center gap-[4vw] lg:grid-cols-[1fr_1.3fr]">
      <div>
        <p className="text-[clamp(0.9rem,1.2vw,1.2rem)] font-semibold uppercase tracking-wide text-accent">Ask the room</p>
        <H>The last time you were struggling, who did you tell first?</H>
        <div className="mt-6 flex items-center gap-5">
          {origin && <QrCode value={`${origin}/poll`} label="QR code for the live poll" size={150} />}
          <div className="text-[clamp(1rem,1.5vw,1.5rem)] leading-snug text-muted">
            Scan and tap one answer.
            <br />
            Anonymous, 5 seconds.
            <p className="mt-3 text-[clamp(1.6rem,3vw,3rem)] font-bold tabular-nums text-ink" aria-live="polite">
              {total} {total === 1 ? "answer" : "answers"}
            </p>
          </div>
        </div>
        {total >= 3 && office && (
          <p className="animate-arrive mt-5 text-[clamp(1.2rem,2vw,2rem)] leading-snug">
            <span className="font-bold text-accent">{office.pct}%</span> of this room went to a support office first.
          </p>
        )}
      </div>
      <Bars caption="Live answers from this room" unit="% of answers" rows={rows} />
    </div>
  );
}

function Bars({ caption, unit, rows }: { caption: string; unit: string; rows: { label: string; pct: number; shown: string }[] }) {
  const max = Math.max(1, ...rows.map((d) => d.pct));
  return (
    <figure>
      <figcaption className="mb-4 text-[clamp(0.9rem,1.2vw,1.2rem)] font-semibold">
        {caption} <span className="font-normal text-muted">({unit})</span>
      </figcaption>
      <ul className="space-y-2.5" aria-hidden>
        {rows.map((d) => {
          const hl = d.label === survey.highlight;
          return (
            <li key={d.label} className="group grid grid-cols-[minmax(10rem,19rem)_1fr] items-center gap-3" title={`${d.label}: ${d.shown}`}>
              <span className={`text-right text-[clamp(0.85rem,1.15vw,1.15rem)] ${hl ? "font-bold" : "text-muted"}`}>{d.label}</span>
              <span className="flex items-center gap-2">
                <span
                  className={`h-[clamp(1.1rem,2.2vh,1.6rem)] rounded-r-[4px] transition-[width,filter] duration-500 group-hover:brightness-90 ${hl ? "bg-accent" : "bg-[#c9c2b8]"}`}
                  style={{ width: `${(d.pct / max) * 85}%`, minWidth: d.pct > 0 ? 4 : 0 }}
                />
                <span className={`text-[clamp(0.85rem,1.15vw,1.15rem)] tabular-nums ${hl ? "font-bold" : "text-muted"}`}>{d.shown}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {rows.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.shown}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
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
        <Link href="/relay" target="_blank" className="rounded-xl bg-ink px-6 py-3 font-semibold text-white">
          Open the Relay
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
        <span className="font-semibold">Baton is that protocol as a 20-second tool, and its 3-minute drill is the training.</span>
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
