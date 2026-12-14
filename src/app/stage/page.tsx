"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BatonMark, DemoLabel } from "@/components/ui";

/**
 * Stage view: the staff laptop, the student's phone and the office board, all
 * live, on one projector. The fallback when phone mirroring fails, and the
 * view the backup video is recorded from. Each frame is the real page.
 */
export default function StagePage() {
  const [run, setRun] = useState(0);
  const [busy, setBusy] = useState(false);

  async function reset() {
    setBusy(true);
    await fetch("/api/demo/reset", { method: "POST" }).catch(() => {});
    setRun((r) => r + 1);
    setBusy(false);
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#e6eadb]">
      <header className="flex items-center justify-between gap-3 px-5 py-2">
        <span className="flex items-center gap-3">
          <span className="campus-brand">
            <BatonMark size={30} /> Baton
          </span>
          <span className="text-muted">One disclosure, three screens, live</span>
        </span>
        <span className="flex items-center gap-3 text-sm">
          <DemoLabel />
          <button onClick={reset} disabled={busy} className="rounded-lg border border-line bg-card px-3 py-1 hover:bg-paper">
            {busy ? "Resetting…" : "Reset"}
          </button>
          <Link href="/relay" target="_blank" className="rounded-lg bg-ink px-3 py-1 font-semibold text-white hover:opacity-90">
            Relay view
          </Link>
          <Link href="/pitch" className="rounded-lg border border-line bg-card px-3 py-1 hover:bg-paper">
            Slides
          </Link>
        </span>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[1fr_auto] gap-4 px-5 pb-4">
        <div className="grid min-h-0 grid-rows-[1.7fr_1fr] gap-4">
          <Device label="Professor's laptop" kind="laptop">
            <ScaledFrame key={`s${run}`} src="/staff" title="Staff screen" width={1300} height={640} />
          </Device>
          <Device label="Offices: what each one receives" kind="browser">
            <ScaledFrame key={`o${run}`} src="/office/demo" title="Office view" width={1300} height={400} />
          </Device>
        </div>
        <Device label="Student's phone" kind="phone">
          <ScaledFrame key={`p${run}`} src="/inbox/demo" title="Student phone" width={400} height={860} />
        </Device>
      </main>
    </div>
  );
}

function Device({ label, kind, children }: { label: string; kind: "laptop" | "browser" | "phone"; children: ReactNode }) {
  const shell =
    kind === "phone"
      ? "h-full aspect-[400/860] rounded-[2.2rem] border-[10px] border-[#1c1917] bg-black shadow-2xl"
      : kind === "laptop"
        ? "h-full rounded-xl border-[8px] border-[#1c1917] bg-black shadow-xl"
        : "h-full rounded-xl border border-line bg-card shadow-lg";
  return (
    <section className="flex min-h-0 flex-col">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{label}</h2>
      <div className={`relative min-h-0 flex-1 overflow-hidden ${shell}`}>
        {kind === "browser" && (
          <div aria-hidden className="flex h-6 items-center gap-1.5 border-b border-line bg-paper px-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#e5867a]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#e8c36b]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#86c27f]" />
          </div>
        )}
        <div className={kind === "browser" ? "absolute inset-x-0 bottom-0 top-6" : "absolute inset-0"}>{children}</div>
      </div>
    </section>
  );
}

/** Renders a page at its real size, scaled to fit the box, so it looks exactly like the device would. */
function ScaledFrame({ src, title, width, height }: { src: string; title: string; width: number; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(el.clientWidth / width, el.clientHeight / height));
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);
  return (
    <div ref={box} className="flex h-full w-full items-start justify-center overflow-hidden bg-paper">
      <div style={{ width: width * scale, height: height * scale }} className="overflow-hidden">
        {scale > 0 && (
          <iframe
            src={src}
            title={title}
            style={{ width, height, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }}
          />
        )}
      </div>
    </div>
  );
}
