"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BatonMark, btn } from "@/components/ui";
import survey from "@/data/survey.json";

const KEY = "baton-poll-voted";
const ICONS: Record<string, string> = {
  Friend: "🧑‍🤝‍🧑",
  Family: "🏡",
  "Professor or TA": "🎓",
  "Warden or RA": "🛏️",
  "Counsellor or support office": "💬",
  "No one": "🤐",
  Other: "✳️",
};

/** The audience's side of "Ask the room". Anonymous, one tap, one vote per phone. */
export default function PollPage() {
  const [state, setState] = useState<"loading" | "open" | "sending" | "done">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setState(localStorage.getItem(KEY) ? "done" : "open"), 0);
    return () => clearTimeout(id);
  }, []);

  async function choose(choice: string) {
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choice }),
      });
      if (!res.ok) throw new Error();
      localStorage.setItem(KEY, "1");
      setState("done");
    } catch {
      setError("That didn't go through. Try again?");
      setState("open");
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 py-10">
      <p className="flex items-center gap-2 font-semibold">
        <BatonMark /> Baton · quick poll
      </p>
      {state === "done" ? (
        <div className="animate-pop mt-16 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent text-4xl text-white">✓</div>
          <h1 className="mt-5 text-2xl font-bold">Thanks. Now look at the screen.</h1>
          <p className="mt-2 text-muted">Your answer was counted anonymously. Nothing about you was stored.</p>
        </div>
      ) : (
        <>
          <h1 className="mt-6 text-2xl font-bold leading-tight tracking-tight">{survey.question}</h1>
          <p className="mt-2 text-sm text-muted">Anonymous. One tap. No name, no login.</p>
          <div className="mt-6 grid gap-2.5">
            {survey.results.map((r) => (
              <button
                key={r.label}
                disabled={state !== "open"}
                onClick={() => choose(r.label)}
                className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 text-left text-lg font-medium shadow-sm transition hover:border-accent active:scale-[0.98] disabled:opacity-50"
              >
                <span aria-hidden className="text-2xl">
                  {ICONS[r.label] ?? "•"}
                </span>
                {r.label}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {error}
            </p>
          )}
          <p className="mt-6 text-center text-xs text-muted">
            <Link href="/" className={btn.ghost}>
              What is Baton?
            </Link>
          </p>
        </>
      )}
    </main>
  );
}
