"use client";

import Link from "next/link";
import { useState } from "react";
import { BatonMark, DemoLabel, btn } from "@/components/ui";

const SCREENS = [
  { href: "/staff", title: "Staff intake", note: "Laptop on the projector. Paste, route, send." },
  { href: "/inbox/demo", title: "Phone inbox", note: "Second phone. Buzzes when the link arrives." },
  { href: "/office/demo", title: "Office view", note: "Second tab. Three offices, three different briefs." },
];

export default function Home() {
  const [resetState, setResetState] = useState<"idle" | "done">("idle");

  async function reset() {
    await fetch("/api/demo/reset", { method: "POST" });
    setResetState("done");
    setTimeout(() => setResetState("idle"), 1500);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-16">
      <div className="flex items-center gap-3">
        <BatonMark size={40} />
        <h1 className="text-4xl font-bold tracking-tight">Baton</h1>
      </div>
      <p className="mt-5 text-2xl leading-snug tracking-tight">
        Students don't tell the right office. They tell whoever they trust.{" "}
        <span className="text-accent">Baton makes every trusted adult on campus a right front door.</span>
      </p>

      <div className="mt-10 grid gap-3 sm:grid-cols-3">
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
