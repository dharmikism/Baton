"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { Pipeline } from "@/components/Pipeline";
import { BatonMark, DemoLabel, btn } from "@/components/ui";

const SCREENS = [
  { href: "/stage", title: "Stage view", note: "All three screens live on one projector. Start here if mirroring fails." },
  { href: "/staff", title: "Staff intake", note: "Laptop on the projector. Paste or tap, route, send." },
  { href: "/inbox/demo", title: "Phone inbox", note: "Second phone. Buzzes when the link arrives." },
  { href: "/office/demo", title: "Office view", note: "Second tab. Three offices, three different briefs." },
  { href: "/self", title: "Self-referral", note: "For students who haven't told anyone. Same pipeline." },
  { href: "/impact", title: "Impact dashboard", note: "The pilot metrics, live. Aggregates only, small counts hidden." },
  { href: "/pitch", title: "Pitch slides", note: "Six slides, arrow keys. Works offline." },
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
    <main className="mx-auto w-full max-w-4xl px-5 py-14">
      <div className="flex items-center gap-3">
        <BatonMark size={40} />
        <h1 className="text-4xl font-bold tracking-tight">Baton</h1>
      </div>
      <p className="mt-5 max-w-3xl text-2xl leading-snug tracking-tight">
        Students don't tell the right office. They tell whoever they trust.{" "}
        <span className="text-accent">Baton makes every trusted adult on campus a right front door.</span>
      </p>

      <section className="mt-10" aria-label="How it works">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">How a disclosure travels</h2>
        <div className="mt-2 overflow-hidden rounded-2xl border border-line">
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
        <p className="mt-2 text-sm text-muted">
          The AI labels needs. Code decides who sees what. The student decides last.
        </p>
      </section>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SCREENS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="rounded-2xl border border-line bg-card p-4 shadow-sm transition hover:border-accent"
          >
            <p className="font-semibold">{s.title}</p>
            <p className="mt-1 text-sm text-muted">{s.note}</p>
            <p className="mt-3 font-mono text-xs text-accent">{s.href}</p>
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

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button className={btn.secondary} onClick={reset}>
          {resetState === "done" ? "Cleared ✓" : "Reset demo data"}
        </button>
        <DemoLabel />
      </div>
    </main>
  );
}
