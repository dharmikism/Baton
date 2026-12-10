"use client";

import { useState } from "react";
import { Card, TopBar, btn } from "@/components/ui";
import { CATEGORY_LABELS, type NeedCategory } from "@/lib/categories";
import type { Impact } from "@/lib/server/impact";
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
            <h1 className="text-2xl font-bold tracking-tight">Are students reaching the right office in time?</h1>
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
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Mini label="Referrals" value={data.total} />
              <Mini label="Connected" value={data.status.connected} k={data.k} />
              <Mini label="Opened, still choosing" value={data.status.opened} k={data.k} />
              <Mini label="Student said no" value={data.status.declined} k={data.k} />
              <Mini
                label="Sent with tag mode (no text)"
                value={data.tagModeShare === null ? null : `${Math.round(data.tagModeShare * 100)}%`}
                k={data.k}
              />
            </div>
            <p className="text-xs text-muted">
              “Student said no” is counted on purpose: consent only means something if declining is easy and normal.
              Counts from 1 to {data.k - 1} show as “&lt;{data.k}”.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

function fmtMinutes(m: number): string {
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 48 * 60) return `${(m / 60).toFixed(1)} h`;
  return `${Math.round(m / 60 / 24)} days`;
}

function Tile({ label, hint, value, k }: { label: string; hint: string; value: string | null; k: number }) {
  return (
    <Card>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-1 text-4xl font-bold tracking-tight text-accent">{value ?? <span className="text-muted">–</span>}</p>
      <p className="mt-1 text-xs text-muted">{value === null ? `Shown once there are at least ${k} referrals` : hint}</p>
    </Card>
  );
}

function Mini({ label, value, k = 0 }: { label: string; value: number | string | null; k?: number }) {
  return (
    <div className="rounded-xl bg-card p-3 ring-1 ring-line">
      <p className="text-2xl font-bold tabular-nums">{value === null ? `<${k}` : value}</p>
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
