"use client";

import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { BatonMark, DaysPill, DemoLabel, ShieldBadge, btn } from "@/components/ui";
import { buildBriefRows, formatDate, formatSlot, withheldItems, type BriefInput } from "@/lib/briefs";
import type { StopChoice } from "@/lib/schemas";
import type { StopView, StudentView } from "@/lib/server/views";

type Phase = "loading" | "error" | "choosing" | "submitting" | "booked" | "paused" | "declined";

export default function StudentRoutePage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">Opening your route…</p>}>
      <StudentRoute />
    </Suspense>
  );
}

function StudentRoute() {
  const { token } = useParams<{ token: string }>();
  const [view, setView] = useState<StudentView | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, StopChoice>>({});
  const [name, setName] = useState("");
  const [booked, setBooked] = useState<{ serviceId: string; slot: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/r/${token}`, { cache: "no-store" });
      const json = await res.json();
      if (cancelled) return;
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
        setPhase("error");
        return;
      }
      const v = json as StudentView;
      setView(v);
      setChoices(
        Object.fromEntries(
          v.stops.map((s) => [
            s.serviceId,
            { serviceId: s.serviceId, include: !s.optional, slot: s.slots[0], studentNote: "", includeStaffText: false, datesAffected: "" },
          ]),
        ),
      );
      if (v.status === "connected") {
        setBooked(v.booked);
        setPhase("booked");
      } else if (v.status === "declined") setPhase("declined");
      else setPhase("choosing");
    })().catch(() => {
      if (!cancelled) {
        setError("Can't reach Baton right now. Your link still works; try again in a moment.");
        setPhase("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const update = (id: string, patch: Partial<StopChoice>) =>
    setChoices((c) => ({ ...c, [id]: { ...c[id], ...patch } }));

  const included = view ? view.stops.filter((s) => choices[s.serviceId]?.include) : [];

  async function approve() {
    if (!view || !name.trim() || included.length === 0) return;
    setPhase("submitting");
    setError(null);
    try {
      const res = await fetch("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, studentName: name.trim(), choices: Object.values(choices) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Booking failed");
      setBooked(json.booked);
      setPhase("booked");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Booking failed");
      setPhase("choosing");
    }
  }

  async function decline() {
    await fetch("/api/decline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).catch(() => {});
    setPhase("declined");
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-40 pt-5">
      <header className="mb-4 flex items-center justify-between">
        <span className="flex items-center gap-2 font-semibold">
          <BatonMark /> Baton
        </span>
        <span className="text-xs text-muted">Private link · no login</span>
      </header>

      {phase === "loading" && <p className="py-20 text-center text-muted">Opening your route…</p>}
      {phase === "error" && <p className="rounded-2xl bg-danger-soft p-5 text-danger">{error}</p>}

      {view && phase === "booked" && <Booked view={view} booked={booked} />}

      {view && phase === "paused" && (
        <Notice title="Saved for later">
          Nothing has been sent to any office. This link keeps working until {formatDate(view.expiresAt)}.{" "}
          <button className="underline" onClick={() => setPhase("choosing")}>
            Go back to your route
          </button>
        </Notice>
      )}

      {view && phase === "declined" && (
        <Notice title="No problem">
          Nothing was shared with any office. Your {view.referrerRole.toLowerCase()} only sees that you said no for now.
          If you change your mind, just talk to them again.
        </Notice>
      )}

      {view && (phase === "choosing" || phase === "submitting") && (
        <>
          <div className="rounded-2xl rounded-tl-sm bg-card p-4 shadow-sm ring-1 ring-line">
            <p className="text-xs font-semibold text-muted">From your {view.referrerRole.toLowerCase()}</p>
            <p className="mt-1 leading-relaxed">{view.replyText}</p>
          </div>

          <h1 className="mt-6 text-2xl font-bold tracking-tight">Your route</h1>
          <p className="mt-1 text-muted">{view.summaryForStudent}</p>
          <p className="mt-2 text-sm font-medium">
            You choose who sees what. No office knows anything about you until you tap Approve.
          </p>

          <ol className="relative mt-5">
            {view.stops.map((stop, i) => (
              <Stop
                key={stop.serviceId}
                stop={stop}
                last={i === view.stops.length - 1}
                choice={choices[stop.serviceId]}
                onChange={(p) => update(stop.serviceId, p)}
                view={view}
                name={name}
              />
            ))}
          </ol>

          <div className="fixed inset-x-0 bottom-0 border-t border-line bg-card/95 px-4 py-3 backdrop-blur">
            <div className="mx-auto max-w-xl space-y-2">
              <label className="block text-sm font-medium" htmlFor="name">
                Your name <span className="font-normal text-muted">(only the offices you approve will see it)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  autoComplete="name"
                  className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2.5"
                />
                <button
                  className={btn.primary}
                  onClick={approve}
                  disabled={!name.trim() || included.length === 0 || phase === "submitting"}
                >
                  {phase === "submitting" ? "Booking…" : `Approve & book ${included.length}`}
                </button>
              </div>
              {error && <p className="text-sm text-danger">{error}</p>}
              <div className="flex justify-between text-sm">
                <button className={btn.ghost} onClick={() => setPhase("paused")}>
                  Not now, keep this link
                </button>
                <button className={btn.ghost} onClick={decline}>
                  No thanks
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stop({
  stop,
  last,
  choice,
  onChange,
  view,
  name,
}: {
  stop: StopView;
  last: boolean;
  choice: StopChoice | undefined;
  onChange: (p: Partial<StopChoice>) => void;
  view: StudentView;
  name: string;
}) {
  if (!choice) return null;
  const on = choice.include;
  const s = stop.service;
  const input: BriefInput = {
    service: s,
    needCategories: stop.needCategories,
    tone: view.tone,
    deadline: stop.deadline,
    referrerRole: view.referrerRole,
    scrubbedText: view.scrubbedText,
    choice,
    studentName: name,
  };
  const rows = buildBriefRows(input);
  const withheld = withheldItems(input);

  return (
    <li className="relative pb-5 pl-11">
      {!last && <span className={`absolute left-[15px] top-8 bottom-0 w-1 rounded ${on ? "bg-accent" : "bg-line"}`} />}
      <span
        className={`absolute left-0 top-1 flex h-8 w-8 items-center justify-center rounded-full border-4 text-sm font-bold ${
          on ? "border-accent bg-card text-accent" : "border-line bg-paper text-muted"
        }`}
      >
        {stop.rank}
      </span>

      <div className={`rounded-2xl border bg-card p-4 shadow-sm transition ${on ? "border-line" : "border-dashed border-line opacity-70"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold leading-tight">{s.name}</p>
            <p className="text-sm text-muted">{s.office}</p>
          </div>
          <Toggle on={on} onChange={(v) => onChange({ include: v })} label={`Include ${s.name}`} />
        </div>

        <p className="mt-2 text-sm">{s.blurb}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ShieldBadge shield={s.shield} />
          {stop.optional && <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">Optional</span>}
          {s.reporting_duty && (
            <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn">Must act on reports</span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">
          {s.shield === "confidential" ? "Stays with this service." : s.shield === "academic_record" ? "Outcome goes on your academic file." : "Case note kept by this office only."}{" "}
          <DemoLabel />
        </p>

        {stop.deadline && (
          <div className="mt-3 rounded-xl bg-paper p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Last train</span>
              <DaysPill days={stop.deadline.daysLeft} />
            </div>
            <p className="mt-1 text-sm font-medium">
              {stop.deadline.label}, {formatDate(stop.deadline.dateISO)}
            </p>
            <p className="text-xs text-muted">If missed: {stop.deadline.consequence.toLowerCase()}.</p>
          </div>
        )}

        {on && (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-accent/30 bg-accent-soft/50 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-accent">What they'll see</p>
                <dl className="mt-1 space-y-1 text-sm">
                  {rows.map((r) => (
                    <div key={r.field}>
                      <dt className="text-xs text-muted">{r.label}</dt>
                      <dd className={`break-words ${r.field === "student" && !name.trim() ? "italic text-muted" : ""}`}>{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">What they won't</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {withheld.map((w) => (
                    <li key={w} className="flex gap-1.5">
                      <span aria-hidden className="text-muted">✕</span>
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {s.optional_fields.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Add more, only if you want</p>
                {s.optional_fields.includes("student_note") && (
                  <textarea
                    value={choice.studentNote ?? ""}
                    onChange={(e) => onChange({ studentNote: e.target.value })}
                    rows={2}
                    placeholder="A note for this office (optional)"
                    className="w-full rounded-xl border border-line px-3 py-2 text-sm"
                  />
                )}
                {s.optional_fields.includes("dates_affected") && (
                  <input
                    value={choice.datesAffected ?? ""}
                    onChange={(e) => onChange({ datesAffected: e.target.value })}
                    placeholder="Dates affected, e.g. 2-9 Dec (optional)"
                    className="w-full rounded-xl border border-line px-3 py-2 text-sm"
                  />
                )}
                {s.optional_fields.includes("staff_text") && (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={choice.includeStaffText ?? false}
                      onChange={(e) => onChange({ includeStaffText: e.target.checked })}
                    />
                    <span>
                      Share the message your {view.referrerRole.toLowerCase()} received (names removed), so you don't have
                      to explain it again
                    </span>
                  </label>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="text-sm font-medium" htmlFor={`slot-${s.id}`}>
                Time
              </label>
              <select
                id={`slot-${s.id}`}
                value={choice.slot}
                onChange={(e) => onChange({ slot: e.target.value })}
                className="rounded-xl border border-line bg-card px-3 py-1.5 text-sm"
              >
                {stop.slots.map((sl) => (
                  <option key={sl} value={sl}>
                    {formatSlot(sl)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-accent" : "bg-line"}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

function Booked({ view, booked }: { view: StudentView; booked: { serviceId: string; slot: string }[] }) {
  return (
    <div className="space-y-4">
      <div className="animate-pop rounded-2xl bg-accent p-6 text-center text-white">
        <div className="text-5xl">✓</div>
        <h1 className="mt-2 text-2xl font-bold">You're booked</h1>
        <p className="mt-1 text-white/85">Each office got only what you approved. You won't need to explain it again.</p>
      </div>
      {booked.map((b) => {
        const stop = view.stops.find((s) => s.serviceId === b.serviceId);
        if (!stop) return null;
        return (
          <div key={b.serviceId} className="rounded-2xl border border-line bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{stop.service.name}</p>
                <p className="text-sm text-muted">{stop.service.office}</p>
              </div>
              <ShieldBadge shield={stop.service.shield} />
            </div>
            <p className="mt-2 font-medium">{formatSlot(b.slot)}</p>
            {stop.service.what_to_bring.length > 0 && (
              <p className="mt-1 text-sm text-muted">Bring: {stop.service.what_to_bring.join(", ")}</p>
            )}
          </div>
        );
      })}
      <p className="text-center text-sm text-muted">
        Your {view.referrerRole.toLowerCase()} sees “Connected” and nothing else.
      </p>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 text-muted">{children}</p>
    </div>
  );
}
