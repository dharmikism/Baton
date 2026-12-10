"use client";

import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { DemoLabel, ShieldBadge, TopBar, btn } from "@/components/ui";
import { formatSlot } from "@/lib/briefs";
import type { Shield } from "@/lib/catalog";
import type { OfficeBrief } from "@/lib/server/views";

interface PassData {
  brief: OfficeBrief;
  service: { name: string; office: string; shield: Shield; reportingDuty: boolean };
}

export default function PassPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">Opening pass…</p>}>
      <Pass />
    </Suspense>
  );
}

/** What the office sees when it scans a student's QR pass: the approved brief for its own stop, nothing else. */
function Pass() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PassData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/pass/${token}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(json.error ?? "This pass isn't valid.");
        else setData(json);
      })
      .catch(() => !cancelled && setError("Can't reach Baton right now."));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function checkIn() {
    setBusy(true);
    const res = await fetch(`/api/pass/${token}`, { method: "POST" }).catch(() => null);
    if (res?.ok) setData(await res.json());
    setBusy(false);
  }

  return (
    <div className="min-h-screen">
      <TopBar title="Visit pass" right={<DemoLabel />} />
      <main className="mx-auto max-w-lg px-5 py-6">
        {!data && !error && <p className="py-20 text-center text-muted">Opening pass…</p>}
        {error && (
          <p role="alert" className="rounded-2xl bg-danger-soft p-5 text-danger">
            {error}
          </p>
        )}
        {data && (
          <article className="rounded-2xl border border-line bg-card p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{data.service.office}</p>
            <div className="mt-1 flex items-start justify-between gap-2">
              <h1 className="text-xl font-bold leading-tight">{data.service.name}</h1>
              <ShieldBadge shield={data.service.shield} />
            </div>
            <p className="mt-1 font-medium text-accent">{formatSlot(data.brief.slot)}</p>
            <dl className="mt-4 space-y-2 text-sm">
              {data.brief.rows.map((r) => (
                <div key={r.field} className="grid grid-cols-[8rem_1fr] gap-2">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className={`break-words ${r.field === "student" ? "font-semibold" : ""}`}>{r.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 border-t border-line pt-4" aria-live="polite">
              {data.brief.checkedInAt ? (
                <p className="text-lg font-bold text-accent">
                  ✓ Checked in at{" "}
                  {new Date(data.brief.checkedInAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                </p>
              ) : (
                <button className={`${btn.primary} w-full`} onClick={checkIn} disabled={busy}>
                  {busy ? "Checking in…" : "Student has arrived: check in"}
                </button>
              )}
            </div>
            <p className="mt-3 text-xs text-muted">
              This pass shows only what the student approved for this office. Opening it is logged.
              {data.service.reportingDuty && " This service has a reporting duty."}
            </p>
          </article>
        )}
      </main>
    </div>
  );
}
