"use client";

import { useEffect, useRef, useState } from "react";
import { DemoLabel, ShieldBadge, TopBar } from "@/components/ui";
import { formatSlot } from "@/lib/briefs";
import { getService } from "@/lib/catalog";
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
    <div className="min-h-screen">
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
    <article className={`rounded-xl border border-line bg-card p-4 shadow-sm ${fresh ? "animate-arrive" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold leading-tight">{service.name}</p>
          <p className="text-sm text-accent">{formatSlot(brief.slot)}</p>
        </div>
        <ShieldBadge shield={service.shield} />
      </div>
      <dl className="mt-3 space-y-2 text-sm">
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
      <p className="mt-3 border-t border-line pt-2 text-xs text-muted">
        Approved by the student {new Date(brief.approvedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
        {service.reporting_duty && " · This service has a reporting duty"}
      </p>
    </article>
  );
}
