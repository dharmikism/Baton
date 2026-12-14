"use client";

import { useEffect, useRef, useState } from "react";
import { DemoLabel, SHIELD_TINT, ShieldBadge, TopBar } from "@/components/ui";
import { formatSlot } from "@/lib/briefs";
import { getService } from "@/lib/catalog";
import { SOLUTIONS, getSolution } from "@/lib/solutions";
import type { OfficeBrief } from "@/lib/server/views";
import { usePoll } from "@/lib/use-poll";

const MAIN_OFFICES = ["Financial Aid", "Academic Office", "Counselling Centre"];

export default function OfficeDemoPage() {
  const { data, error } = usePoll<{ briefs: OfficeBrief[] }>("/api/office", 1000);
  const briefs = data?.briefs ?? [];

  // Briefs already on screen at first load don't animate; new arrivals do.
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!data) return;
    if (seen.current === null) {
      seen.current = new Set(data.briefs.map((b) => b.id));
      return;
    }
    const newIds = data.briefs.filter((b) => !seen.current!.has(b.id)).map((b) => b.id);
    if (newIds.length) {
      newIds.forEach((id) => seen.current!.add(id));
      setFresh((f) => new Set([...f, ...newIds]));
    }
  }, [data]);

  const others = [...new Set(briefs.map((b) => b.office))].filter((o) => !MAIN_OFFICES.includes(o));
  const columns = [...MAIN_OFFICES, ...others];

  return (
    <div className="campus min-h-screen">
      <TopBar
        title="Office view"
        right={
          <span className="flex items-center gap-3 text-xs text-muted">
            {error ? <span className="text-danger">{error}</span> : <span>● Live</span>}
            <DemoLabel />
          </span>
        }
      />
      <main className="px-5 py-5">
        <p className="mb-4 max-w-3xl text-sm text-muted">
          One referral, three different briefs. Each office sees only the fields its catalog entry allows, plus what the
          student chose to add. Nothing appears here until the student taps Approve.
        </p>
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(280px, 1fr))` }}>
          {columns.map((office) => {
            const list = briefs.filter((b) => b.office === office);
            return (
              <section key={office} className="rounded-2xl bg-card/60 p-3 ring-1 ring-line">
                <h2 className="flex items-center justify-between px-1 pb-2 font-semibold">
                  {office}
                  <span className="rounded-full bg-paper px-2 text-xs text-muted">{list.length}</span>
                </h2>
                {list.length === 0 && (
                  <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                    No approved referrals yet
                  </p>
                )}
                <div className="space-y-3">
                  {list.map((b) => (
                    <BriefCard key={b.id} brief={b} fresh={fresh.has(b.id)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}

function BriefCard({ brief, fresh }: { brief: OfficeBrief; fresh: boolean }) {
  const service = getService(brief.serviceId);
  return (
    <article className={`overflow-hidden rounded-[18px] border border-line bg-card ${fresh ? "animate-arrive" : ""}`}>
      <div className={`flex items-start justify-between gap-2 p-4 ${SHIELD_TINT[service.shield]}`}>
        <div>
          <p className="font-semibold leading-tight">{service.name}</p>
          <p className="mt-0.5 text-sm">{formatSlot(brief.slot)}</p>
        </div>
        <ShieldBadge shield={service.shield} solid />
      </div>
      <div className="p-4">
      <dl className="space-y-2 text-sm">
        {brief.rows.map((r) => (
          <div key={r.field} className="grid grid-cols-[7.5rem_1fr] gap-2">
            <dt className="text-muted">{r.label}</dt>
            <dd className={`break-words ${r.field === "student" ? "font-semibold" : ""}`}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {brief.checkedInAt && (
        <p className="mt-3 rounded-lg bg-accent-soft px-2 py-1 text-sm font-semibold text-accent">
          ✓ Checked in with QR pass at{" "}
          {new Date(brief.checkedInAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
        </p>
      )}
      <Verdict brief={brief} />
      <p className="mt-3 border-t border-line pt-2 text-xs text-muted">
        Approved by the student {new Date(brief.approvedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
        {service.reporting_duty && " · This service has a reporting duty"}
      </p>
      </div>
    </article>
  );
}

/**
 * After meeting the student, the office says whether it was the right place.
 * This is the only signal routing memory learns from, and only if the student
 * opted in (the office is not told whether they did). After "Right office" it
 * can pick what helped from a closed list, never free text.
 */
function Verdict({ brief }: { brief: OfficeBrief }) {
  const [mine, setMine] = useState<"right" | "wrong" | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const verdict = brief.verdict ?? mine;
  const options = SOLUTIONS[brief.serviceId] ?? [];
  const helped = brief.solutionId ? getSolution(brief.serviceId, brief.solutionId) : null;

  async function mark(v: "right" | "wrong", solutionId: string | null = null) {
    setBusy(true);
    const res = await fetch("/api/memory/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ referralId: brief.referralId, briefId: brief.id, verdict: v, solutionId }),
    }).catch(() => null);
    setBusy(false);
    if (res && (res.ok || res.status === 409)) setMine(v);
  }

  if (verdict) {
    return (
      <p className="mt-3 rounded-lg bg-paper px-2 py-1 text-xs text-muted">
        {verdict === "right" ? "✓ Marked: right office." : "✗ Marked: not the right office."}
        {helped && ` What helped: ${helped.label}.`} If the student allowed it,
        this steers the next similar referral.
      </p>
    );
  }
  if (picking) {
    return (
      <div className="mt-3 rounded-lg bg-paper p-2 text-xs" role="group" aria-label="What helped this student?">
        <p className="font-semibold">What helped this student?</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {options.map((o) => (
            <button
              key={o.id}
              disabled={busy}
              onClick={() => mark("right", o.id)}
              className="rounded-full border border-accent/40 bg-card px-2.5 py-1 text-left hover:bg-accent-soft disabled:opacity-50"
            >
              {o.label}
            </button>
          ))}
          <button disabled={busy} onClick={() => mark("right")} className="px-2 py-1 text-muted underline disabled:opacity-50">
            Something else
          </button>
          <button disabled={busy} onClick={() => setPicking(false)} className="px-2 py-1 text-muted underline disabled:opacity-50">
            Back
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted">Right place for this student?</span>
      <button
        disabled={busy}
        onClick={() => (options.length ? setPicking(true) : mark("right"))}
        className="rounded-full bg-accent px-2.5 py-1 font-semibold text-white disabled:opacity-50"
      >
        Right office ✓
      </button>
      <button
        disabled={busy}
        onClick={() => mark("wrong")}
        className="rounded-full border border-line px-2.5 py-1 text-muted hover:text-ink disabled:opacity-50"
      >
        Not the right office
      </button>
    </div>
  );
}
