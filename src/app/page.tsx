"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { Pipeline } from "@/components/Pipeline";
import { BatonMark, DemoLabel, btn } from "@/components/ui";

const DOORS = [
  { href: "/staff", role: "Staff & mentors", title: "Help a student", note: "Find the right campus offices and words to reply when a student confides in you." },
  { href: "/friend", role: "Friends & peers", title: "Support a friend", note: "Work out what to say and give your friend a private link they can use when ready." },
  { href: "/self", role: "For yourself", title: "Find help for me", note: "Explore your options without a login. You choose what each office gets to see." },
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
    <main className="landing">
      <header className="landing-header">
        <div className="landing-shell nav-inner">
          <Link href="/" aria-label="Baton home" className="brand"><BatonMark size={38} />Baton</Link>
          <nav aria-label="Main navigation">
            <a href="#how">How it works</a>
            <a href="#demo">Demo screens</a>
          </nav>
        </div>
      </header>
      <div className="landing-shell pb-16">
        <section className="hero">
          <div className="hero-copy">
            <p className="section-label">Campus support</p>
            <h1>It starts with<br />a <em>conversation.</em></h1>
            <p className="hero-summary">Find the right campus help for yourself or someone you care about. The student chooses what each office sees.</p>
            <a className="hero-action" href="#doors">Find support <span aria-hidden>↓</span></a>
          </div>
          <div className="campus-photo">
            <Image src="/campus.jpg" alt="" fill preload sizes="(max-width: 760px) 100vw, 50vw" />
          </div>
        </section>
        <section aria-labelledby="doors" className="door-section">
          <h2 id="doors">Who are you here for?</h2>
          <div className="door-grid">
            {DOORS.map(d => (
              <Link key={d.href} href={d.href} className="door-card">
                <div className="door-meta">{d.role}</div>
                <h3>{d.title}</h3>
                <p>{d.note}</p>
                <span aria-hidden className="door-arrow">→</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-16" aria-labelledby="how">
          <h2 id="how" className="landing-title">
            How it works
          </h2>
          <p className="mt-1 text-muted">Names, IDs and contacts are removed in the browser. Urgent concerns bring up crisis contacts first. Offices receive details only after the student approves.</p>
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-card">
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
        </section>

        <section className="mt-16 grid gap-10 lg:grid-cols-[1fr_18rem]" aria-labelledby="demo">
          <div>
            <h2 id="demo" className="landing-title">
              Demo screens
            </h2>
            <ul className="mt-4 border-t-2 border-ink">
              {SCREENS.map((s) => (
                <li key={s.href} className="border-b border-line">
                  <Link
                    href={s.href}
                    className="group grid gap-1 py-3 transition-colors hover:bg-card sm:grid-cols-[12rem_1fr_auto] sm:items-baseline sm:gap-4 sm:px-2"
                  >
                    <span className="font-display text-2xl font-extrabold uppercase leading-none group-hover:text-accent">
                      {s.title}
                    </span>
                    <span className="text-sm text-muted">{s.note}</span>
                    <span className="text-xs text-muted">{s.href}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <aside className="space-y-5">
            <DemoLabel />
            <div className="rounded-xl border-2 border-ink bg-card p-4">
              {origin && <QrCode value={`${origin}/self`} label="QR code for the self-referral page" size={150} />}
              <p className="font-display mt-3 text-2xl font-extrabold uppercase leading-none">Poster QR</p>
              <p className="mt-1 text-sm text-muted">Scan on the same Wi-Fi to self-refer.</p>
            </div>
            <button className={btn.secondary} onClick={reset}>
              {resetState === "done" ? "Cleared" : "Reset demo data"}
            </button>
          </aside>
        </section>
      </div>
    </main>
  );
}
