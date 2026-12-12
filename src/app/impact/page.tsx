"use client";

import { useState } from "react";
import { Card, TopBar, btn } from "@/components/ui";
import { CATEGORY_LABELS, type NeedCategory } from "@/lib/categories";
import type { Impact } from "@/lib/server/impact";
import type { MemoryStats } from "@/lib/server/memory";
import { usePoll } from "@/lib/use-poll";

/**
 * Dean's impact view: the three pilot metrics, live. Aggregates only, with
 * small counts hidden, so it can't be used to look up or single out a student.
 */
export default function ImpactPage() {
  const { data, error } = usePoll<Impact>("/api/impact", 3000);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function simulate() {
    setLoading(true);
    const res = await fetch("/api/impact/simulate", { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setNote(res.ok ? null : (json.error ?? "Couldn't load the simulated term."));
    setLoading(false);
  }

  return (
    <div className="min-h-screen">
      <TopBar
        title="Impact"
        right={
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            Aggregates only · counts under {data?.k ?? 3} hidden · no text
          </span>
        }
      />
      <main className="mx-auto max-w-6xl space-y-5 px-5 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-5xl uppercase">Are students reaching the right office in time?</h1>
            <p className="mt-1 text-muted">
              The three pilot metrics, updating live. Nobody here can see who a referral was about or what they said.
            </p>
          </div>
          {data && data.simulated === 0 && (
            <button className={btn.secondary} onClick={simulate} disabled={loading}>
              {loading ? "Loading…" : "Load a simulated term"}
            </button>
          )}
        </div>

        {data && data.simulated > 0 && (
          <p className="rounded-xl border-2 border-dashed border-warn bg-warn-soft px-4 py-2 text-sm font-semibold text-warn">
            Simulated: {data.simulated} of {data.total} referrals are synthetic demo data, not real students. A pilot
            replaces them with real numbers.
          </p>
        )}
        {note && (
          <p role="alert" className="text-sm text-danger">
            {note}
          </p>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}

        {data && (
          <>
            {/* The scoreboard: the four pilot numbers in one band. */}
            <div className="grid overflow-hidden rounded-xl bg-track text-white sm:grid-cols-2 lg:grid-cols-4 [&>*+*]:border-t [&>*+*]:border-white/15 lg:[&>*+*]:border-l lg:[&>*+*]:border-t-0">
              <Tile
                label="Loop closed"
                hint="Referrals that reached Connected"
                value={data.loopClosure === null ? null : `${Math.round(data.loopClosure * 100)}%`}
                k={data.k}
              />
              <Tile
                label="Median time to a booked slot"
                hint="From the referral to a booked slot with the right office"
                value={data.medianMinutesToConnect === null ? null : fmtMinutes(data.medianMinutesToConnect)}
                k={data.k}
              />
              <Tile
                label="Deadlines beaten"
                hint="Booked before the first stop's deadline closed"
                value={data.deadlinesBeaten ? `${data.deadlinesBeaten.beaten} of ${data.deadlinesBeaten.of}` : null}
                k={data.k}
              />
              <Tile
                label="Retells after the first disclosure"
                hint="The student tells one person; Baton carries it"
                value={data.total ? String(data.retellsAfterFirst) : null}
                k={data.k}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <BarChart
                  title="What students needed"
                  caption="Referrals by need (a referral can have up to 3)"
                  rows={data.needs.map((n) => ({ label: CATEGORY_LABELS[n.category as NeedCategory], value: n.count }))}
                  k={data.k}
                />
              </Card>
              <Card>
                <BarChart
                  title="Front doors"
                  caption="Who the student told first"
                  rows={data.doors.map((d) => ({ label: d.role, value: d.count }))}
                  k={data.k}
                />
              </Card>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Mini label="Referrals" value={data.total} />
              <Mini label="Connected" value={data.status.connected} k={data.k} />
              <Mini label="Opened, still choosing" value={data.status.opened} k={data.k} />
              <Mini label="Student said no" value={data.status.declined} k={data.k} />
              <Mini label="Visits that helped" value={data.helped ? `${data.helped.yes} of ${data.helped.of}` : "–"} />
              <Mini
                label="Sent with tag mode (no text)"
                value={data.tagModeShare === null ? null : `${Math.round(data.tagModeShare * 100)}%`}
                k={data.k}
              />
            </div>
            <p className="text-xs text-muted">
              “Visits that helped” comes from students after the visit, not from offices. It shows once enough students
              have answered both ways to hide any one of them.
            </p>
            <p className="text-xs text-muted">
              “Student said no” is counted on purpose: consent only means something if declining is easy and normal.
              Counts from 1 to {data.k - 1} show as “&lt;{data.k}”.
            </p>
          </>
        )}

        <RoutingMemory />
      </main>
    </div>
  );
}

/**
 * What offices confirmed, reused instead of a fresh AI guess. Active patterns
 * (K separate confirmations) show their short phrase; pending ones show only
 * progress, so one student's words never appear here.
 */
function RoutingMemory() {
  const { data } = usePoll<MemoryStats>("/api/memory", 3000);
  const [loading, setLoading] = useState(false);
  if (!data) return null;
  const st = data.stats;

  async function load() {
    setLoading(true);
    await fetch("/api/memory", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    setLoading(false);
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Routing memory</h2>
          <p className="max-w-2xl text-sm text-muted">
            When an office marks a referral “Right office” and the student opted in, a few scrubbed words about the need
            are kept with that office, plus which fix helped (picked from a fixed list). After {data.k} separate confirmations they route the next similar message, with
            no AI call. Safety and crisis referrals are never learned.
          </p>
        </div>
        {data.simulatedCount === 0 && (
          <button className={btn.secondary} onClick={load} disabled={loading}>
            {loading ? "Loading…" : "Load verified cases (simulated)"}
          </button>
        )}
      </div>

      {data.simulatedCount > 0 && (
        <p className="mt-3 rounded-xl border-2 border-dashed border-warn bg-warn-soft px-3 py-1.5 text-xs font-semibold text-warn">
          Simulated: {data.simulatedCount} patterns stand in for a previous term&apos;s office confirmations.
        </p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Mini label="Active patterns" value={data.activeCount} />
        <Mini label={`Waiting for ${data.k} confirmations`} value={data.pendingCount} />
        <Mini label="Answered by memory" value={st.answered} />
        <Mini label="AI calls avoided" value={st.lookups ? `${st.avoidedPct}%` : "–"} />
        <Mini label="Memory match time" value={st.lookups ? `${st.avgMemoryMs} ms` : "–"} />
        <Mini label="AI call time" value={st.aiCalls && st.avgAiMs ? `${(st.avgAiMs / 1000).toFixed(1)} s` : "–"} />
      </div>
      <p className="mt-2 text-xs text-muted">
        Matching runs on this server with a small local model ({data.matcher === "semantic" ? "loaded" : data.matcher === "loading" ? "loading" : "off, using word overlap"}).
        Office verdicts this session: {st.learned} confirmations, {st.rejected} “not the right office”.
      </p>

      {data.active.length > 0 && (
        <div className="mt-4 max-h-72 overflow-auto rounded-xl ring-1 ring-line">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-paper text-xs text-muted">
              <tr>
                <th className="px-3 py-1.5 font-medium">Need, in a few words</th>
                <th className="px-3 py-1.5 font-medium">Confirmed office</th>
                <th className="px-3 py-1.5 font-medium">What helped</th>
                <th className="px-3 py-1.5 text-right font-medium">Confirmations</th>
              </tr>
            </thead>
            <tbody>
              {data.active.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-3 py-1.5">
                    “{p.phrase}” <span className="text-xs text-muted">· {CATEGORY_LABELS[p.category as NeedCategory]}</span>
                  </td>
                  <td className="px-3 py-1.5 text-muted">{p.service}</td>
                  <td className="px-3 py-1.5 text-muted">{p.solution ? p.solution.label : "–"}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {p.confirmations}
                    {p.simulated && <span className="ml-1 text-xs text-warn">sim</span>}
                    {p.rejections > 0 && <span className="ml-1 text-xs text-danger">−{p.rejections}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.pending.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
          {data.pending.map((p) => (
            <li key={p.id} className="rounded-full bg-paper px-2 py-0.5 text-muted">
              {p.office}: {p.confirmations} of {data.k} · words hidden until confirmed
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function fmtMinutes(m: number): string {
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 48 * 60) return `${(m / 60).toFixed(1)} h`;
  return `${Math.round(m / 60 / 24)} days`;
}

function Tile({ label, hint, value, k }: { label: string; hint: string; value: string | null; k: number }) {
  return (
    <div className="p-5">
      <p className="text-sm font-medium text-white/80">{label}</p>
      <p className="font-display mt-2 whitespace-nowrap text-6xl font-black leading-none tabular-nums text-handoff xl:text-7xl">
        {value ?? <span className="text-white/30">–</span>}
      </p>
      <p className="mt-2 text-xs text-white/60">{value === null ? `Shown once there are at least ${k} referrals` : hint}</p>
    </div>
  );
}

function Mini({ label, value, k = 0 }: { label: string; value: number | string | null; k?: number }) {
  return (
    <div className="rounded-xl bg-card p-3 ring-1 ring-line">
      <p className="font-display text-4xl font-extrabold leading-none tabular-nums">{value === null ? `<${k}` : value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

/** Single-series horizontal bars, sorted, values labelled directly. Suppressed counts show "<k" and no bar. */
function BarChart({
  title,
  caption,
  rows,
  k,
}: {
  title: string;
  caption: string;
  rows: { label: string; value: number | null }[];
  k: number;
}) {
  const sorted = [...rows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const max = Math.max(1, ...sorted.map((r) => r.value ?? 0));
  return (
    <figure>
      <figcaption>
        <span className="font-semibold">{title}</span> <span className="text-sm text-muted">{caption}</span>
      </figcaption>
      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No referrals yet.</p>
      ) : (
        <ul className="mt-3 space-y-1.5" aria-hidden>
          {sorted.map((r) => (
            <li
              key={r.label}
              title={`${r.label}: ${r.value ?? `fewer than ${k}`}`}
              className="group grid grid-cols-[minmax(7rem,12rem)_1fr] items-center gap-3"
            >
              <span className="truncate text-right text-sm text-muted">{r.label}</span>
              <span className="flex items-center gap-2">
                {r.value !== null && (
                  <span
                    className="h-4 rounded-r-[4px] bg-accent transition-[filter] group-hover:brightness-90"
                    style={{ width: `${(r.value / max) * 85}%`, minWidth: 4 }}
                  />
                )}
                <span className="text-sm tabular-nums">{r.value ?? `<${k}`}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <table className="sr-only">
        <caption>
          {title}: {caption}
        </caption>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.value ?? `fewer than ${k}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
