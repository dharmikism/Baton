"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState, type CSSProperties } from "react";
import { FollowUp } from "@/components/FollowUp";
import { QrCode } from "@/components/QrCode";
import { QuickExit } from "@/components/QuickExit";
import { BatonMark, DaysPill, DemoLabel, RerouteNote, SHIELD_TINT, ShieldBadge } from "@/components/ui";
import { buildBriefRows, formatDate, formatSlot, withheldItems, type BriefInput } from "@/lib/briefs";
import { LANGS, STRINGS, deadlineText, locale, serviceText, withheldText, type Lang } from "@/lib/i18n";
import type { StopChoice } from "@/lib/schemas";
import type { BookedStop, StudentView } from "@/lib/server/views";
import { usePoll } from "@/lib/use-poll";

type Phase = "loading" | "error" | "choosing" | "submitting" | "booked" | "paused" | "declined";

const LANG_KEY = "baton.lang";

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
  const [learn, setLearn] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const t = STRINGS[lang];

  // Remember the student's language on this device only.
  useEffect(() => {
    const saved = new URLSearchParams(window.location.search).get("lang") ?? localStorage.getItem(LANG_KEY);
    if (saved === "hi" || saved === "en") {
      const id = setTimeout(() => setLang(saved), 0);
      return () => clearTimeout(id);
    }
  }, []);
  function chooseLang(l: Lang) {
    setLang(l);
    localStorage.setItem(LANG_KEY, l);
  }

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
      if (v.status === "connected") setPhase("booked");
      else if (v.status === "declined") setPhase("declined");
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
        body: JSON.stringify({ token, studentName: name.trim(), choices: Object.values(choices), learn }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Booking failed");
      setView({ ...view, status: "connected", booked: json.booked });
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
    <div lang={lang} className={`campus mx-auto w-full max-w-xl px-4 pt-14 ${phase === "choosing" || phase === "submitting" ? "pb-48" : "pb-10"}`}>
      <QuickExit label={t.quickExit} hint={t.quickExitHint} />
      <header className="mb-4 flex items-center justify-between gap-2">
        <span className="campus-brand">
          <BatonMark size={31} /> Baton
        </span>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted sm:inline">{t.privateLink}</span>
          <div role="group" aria-label="Language" className="flex rounded-full border border-line bg-card p-0.5 text-xs">
            {LANGS.map((l) => (
              <button
                key={l.id}
                lang={l.id}
                aria-pressed={lang === l.id}
                onClick={() => chooseLang(l.id)}
                className={`rounded-full px-2.5 py-1 font-medium ${lang === l.id ? "bg-track text-white" : "text-muted hover:text-ink"}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {phase === "loading" && <p className="py-20 text-center text-muted">{t.opening}</p>}
      {phase === "error" && (
        <p role="alert" className="rounded-2xl bg-danger-soft p-5 text-danger">
          {error}
        </p>
      )}

      {view && phase === "booked" && <Booked view={view} token={token} lang={lang} />}

      {view && phase === "paused" && (
        <Notice title={t.savedTitle}>
          {t.savedBody(formatDate(view.expiresAt, locale(lang)))}{" "}
          <button className="underline" onClick={() => setPhase("choosing")}>
            {t.goBack}
          </button>
        </Notice>
      )}

      {view && phase === "declined" && <Notice title={t.declinedTitle}>{t.declinedBody(view.referrerRole)}</Notice>}

      {view && (phase === "choosing" || phase === "submitting") && (
        <>
          <div className="phone-hero">
            <p className="phone-hero-title">{t.hello}</p>
            <div className="phone-note">
              <p className="text-sm font-semibold text-muted">{t.fromYour(view.referrerRole)}</p>
              <p lang="en" className="mt-1">
                {view.replyText}
              </p>
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-[#d2edac]" aria-label="Before you start">
              {t.reassure.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          <h1 className="mt-9">{t.yourRoute}</h1>
          <p lang="en" className="mt-1 text-muted">
            {view.summaryForStudent}
          </p>
          <p className="mt-2 text-sm font-medium">{t.youChoose}</p>

          <ol className="relative mt-5">
            {view.stops.map((stop, i) => (
              <Stop
                key={stop.serviceId}
                index={i}
                stop={stop}
                last={i === view.stops.length - 1}
                choice={choices[stop.serviceId]}
                onChange={(p) => update(stop.serviceId, p)}
                view={view}
                name={name}
                lang={lang}
              />
            ))}
          </ol>

          <label className="flex items-start gap-3 rounded-2xl border border-line p-4 text-sm text-muted">
            <input
              type="checkbox"
              checked={learn}
              onChange={(e) => setLearn(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span>
              <span className="block font-semibold text-ink">{t.learnLabel}</span>
              {t.learnNote}
            </span>
          </label>

          <div className="phone-dock fixed inset-x-0 bottom-0 z-40 rounded-t-3xl bg-track px-4 pb-3 pt-4 text-[#fffaf0]">
            <div className="mx-auto max-w-xl space-y-2">
              <label className="block text-sm font-medium" htmlFor="name">
                {t.yourName} <span className="font-normal text-[#c9d8cc]">{t.nameNote}</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.namePlaceholder}
                  autoComplete="name"
                  className="min-w-0 flex-1 rounded-full bg-[#fffaf0] px-4 py-2.5 text-ink placeholder:text-muted"
                />
                <button
                  className="lime-btn shrink-0"
                  onClick={approve}
                  disabled={!name.trim() || included.length === 0 || phase === "submitting"}
                >
                  {phase === "submitting" ? t.booking : t.approve(included.length)}
                </button>
              </div>
              {error && (
                <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              )}
              <div className="flex justify-between text-sm">
                <button className="rounded-full px-2 py-1.5 text-[#e0e8dd] hover:text-white hover:underline" onClick={() => setPhase("paused")}>
                  {t.notNow}
                </button>
                <button className="rounded-full px-2 py-1.5 text-[#e0e8dd] hover:text-white hover:underline" onClick={decline}>
                  {t.noThanks}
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
  index,
  stop,
  last,
  choice,
  onChange,
  view,
  name,
  lang,
}: {
  index: number;
  stop: StudentView["stops"][number];
  last: boolean;
  choice: StopChoice | undefined;
  onChange: (p: Partial<StopChoice>) => void;
  view: StudentView;
  name: string;
  lang: Lang;
}) {
  if (!choice) return null;
  const t = STRINGS[lang];
  const on = choice.include;
  const s = stop.service;
  const text = serviceText(s, lang);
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
  const deadline = stop.deadline ? deadlineText(stop.deadline, lang) : null;
  const from = stop.reroutedFromService;

  return (
    <li className="relative pb-6 pl-11" style={{ "--i": index, "--on": on ? 1 : 0 } as CSSProperties}>
      {!last && <span aria-hidden className="stop-line" />}
      <span
        aria-hidden
        className={`stop-node absolute left-0 top-1 flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${
          on ? "border-track bg-track text-lime" : "border-line bg-paper text-muted"
        }`}
      >
        {stop.rank}
      </span>

      <div className={`overflow-hidden rounded-[20px] border bg-card transition-colors ${on ? "border-line" : "border-dashed border-muted/40"}`}>
        <div className={`p-4 transition-colors ${on ? SHIELD_TINT[s.shield] : "bg-paper"}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl">{text.name}</h2>
              <p className="mt-0.5 text-sm text-muted">{text.office}</p>
            </div>
            <Toggle on={on} onChange={(v) => onChange({ include: v })} label={t.include(text.name)} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ShieldBadge shield={s.shield} lang={lang} solid />
            {stop.optional && <span className="rounded-full bg-card px-2 py-0.5 text-xs text-muted">{t.optional}</span>}
            {s.reporting_duty && (
              <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn">{t.mustAct}</span>
            )}
          </div>
        </div>
        <div className="p-4 pt-3">

        {from && (
          <RerouteNote text={t.rerouted(serviceText(from, lang).name, Math.round(from.typical_wait_hours / 24))} />
        )}

        <p className="mt-1">{text.blurb}</p>

        <details className="group mt-2 text-sm">
          <summary className="cursor-pointer list-none font-medium text-accent">
            <span aria-hidden className="mr-1 inline-block transition group-open:rotate-90">›</span>
            {t.whyTitle}
          </summary>
          <div className="mt-2 space-y-1.5 rounded-xl bg-paper p-3">
            {stop.evidence.length > 0 && (
              <div>
                <p className="text-xs text-muted">{t.whyYouSaid}</p>
                {stop.evidence.map((e) => (
                  <p key={e} lang="en" className="italic">
                    “{e}”
                  </p>
                ))}
              </div>
            )}
            <p>{stop.deadline ? t.whyDeadline(stop.deadline.daysLeft) : t.whyNoDeadline}</p>
            {stop.optional && <p>{t.whyOptional}</p>}
            <p className="text-xs text-muted">{t.whyCode}</p>
          </div>
        </details>

        <p className="mt-2 text-xs text-muted">
          {t.shieldLine[s.shield]} <DemoLabel lang={lang} />
        </p>

        {stop.deadline && deadline && (
          <div className="mt-3 rounded-xl bg-paper p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{t.lastTrain}</span>
              <DaysPill days={stop.deadline.daysLeft} lang={lang} />
            </div>
            <p className="mt-1 text-sm font-medium">
              {deadline.label}, {formatDate(stop.deadline.dateISO, locale(lang))}
            </p>
            <p className="text-xs text-muted">
              {t.ifMissed} {lang === "en" ? deadline.consequence.toLowerCase() : deadline.consequence}.
            </p>
          </div>
        )}

        <div className="fold" data-open={on} inert={!on}>
          <div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-accent-soft p-3">
                <p className="text-sm font-bold text-accent">{t.theyllSee}</p>
                <dl className="mt-1 space-y-1 text-sm">
                  {rows.map((r) => (
                    <div key={r.field}>
                      <dt className="text-xs text-muted">{t.rowLabel[r.label] ?? r.label}</dt>
                      <dd
                        lang={r.field === "student" && !name.trim() ? undefined : "en"}
                        className={`break-words ${r.field === "student" && !name.trim() ? "italic text-muted" : ""}`}
                      >
                        {r.field === "student" && !name.trim() && lang === "hi" ? "सिर्फ़ आपकी मंज़ूरी पर साझा होगा" : r.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {lang !== "en" && <p className="mt-2 text-[11px] text-muted">{t.sentAsIs}</p>}
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="text-sm font-bold">{t.theyWont}</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {withheld.map((w) => (
                    <li key={w} className="flex gap-1.5">
                      <span aria-hidden className="text-muted">
                        ✕
                      </span>
                      {withheldText(w, view.referrerRole, lang)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {s.optional_fields.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-semibold">{t.addMore}</p>
                {s.optional_fields.includes("student_note") && (
                  <textarea
                    aria-label={t.notePlaceholder}
                    value={choice.studentNote ?? ""}
                    onChange={(e) => onChange({ studentNote: e.target.value })}
                    rows={2}
                    placeholder={t.notePlaceholder}
                    className="w-full rounded-xl border border-line px-3 py-2 text-sm"
                  />
                )}
                {s.optional_fields.includes("dates_affected") && (
                  <input
                    aria-label={t.datesPlaceholder}
                    value={choice.datesAffected ?? ""}
                    onChange={(e) => onChange({ datesAffected: e.target.value })}
                    placeholder={t.datesPlaceholder}
                    className="w-full rounded-xl border border-line px-3 py-2 text-sm"
                  />
                )}
                {s.optional_fields.includes("staff_text") && (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1 accent-accent"
                      checked={choice.includeStaffText ?? false}
                      onChange={(e) => onChange({ includeStaffText: e.target.checked })}
                    />
                    <span>{t.shareMessage(view.referrerRole)}</span>
                  </label>
                )}
              </div>
            )}

            <fieldset className="mt-4">
              <legend className="text-sm font-semibold">{t.time}</legend>
              <div className="mt-2 flex flex-wrap gap-2 p-0.5">
                {stop.slots.map((sl) => (
                  <label key={sl} className="slot">
                    <input
                      type="radio"
                      name={`slot-${s.id}`}
                      value={sl}
                      checked={choice.slot === sl}
                      onChange={() => onChange({ slot: sl })}
                      className="sr-only"
                    />
                    {formatSlot(sl, locale(lang))}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
        </div>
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
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-track" : "bg-muted/50"}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

function Booked({ view, token, lang }: { view: StudentView; token: string; lang: Lang }) {
  const t = STRINGS[lang];
  // Keep the passes live, so "Checked in" appears when the office scans.
  const { data } = usePoll<StudentView>(`/api/r/${token}`, 3000);
  // An answer just given shows at once, until the next poll brings it back.
  const [answered, setAnswered] = useState<{ booked: BookedStop[]; over: StudentView | null } | null>(null);
  const booked: BookedStop[] = answered && answered.over === data ? answered.booked : (data?.booked ?? view.booked);

  // QR codes need an absolute URL. On the LAN launcher this is the laptop's IP, so a phone can scan it.
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setOrigin(window.location.origin), 0);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="space-y-4">
      <div className="phone-hero">
        <BatonRun />
        <h1 className="mt-4">{t.bookedTitle}</h1>
        <p className="mt-2 text-[#e0e8dd]">{t.bookedBody}</p>
      </div>
      {booked.map((b) => {
        const stop = view.stops.find((s) => s.serviceId === b.serviceId);
        if (!stop) return null;
        const text = serviceText(stop.service, lang);
        const passPath = `/pass/${b.pass}`;
        return (
          <div key={b.serviceId} className="ticket">
            <div className={`p-5 ${SHIELD_TINT[stop.service.shield]}`}>
            <p className="text-2xl font-semibold tracking-tight">{formatSlot(b.slot, locale(lang))}</p>
            <h2 className="mt-3 text-lg">{text.name}</h2>
            <p className="mb-3 text-sm text-muted">{text.office}</p>
            <ShieldBadge shield={stop.service.shield} lang={lang} solid />
            {text.bring.length > 0 && (
              <p className="mt-3 text-sm">
                {t.bring} {text.bring.join(", ")}
              </p>
            )}
            </div>
            <div aria-hidden className="ticket-tear" />
            <div className="p-5">
            <div className="flex items-center gap-4">
              {origin && <QrCode value={`${origin}${passPath}`} label={`${t.showPass}: ${text.name}`} size={112} />}
              <div className="space-y-2 text-sm">
                <p className="font-medium">{t.showPass}</p>
                {b.checkedInAt ? (
                  <p className="stamp text-accent">✓ {t.checkedIn}</p>
                ) : (
                  <Link href={passPath} target="_blank" className="text-accent underline">
                    {t.openPass}
                  </Link>
                )}
              </div>
            </div>
            {b.visited && (
              <FollowUp stop={b} token={token} lang={lang} onChange={(next) => setAnswered({ booked: next, over: data })} />
            )}
            </div>
          </div>
        );
      })}
      <p className="text-center text-sm text-muted">{t.referrerSees(view.referrerRole)}</p>
    </div>
  );
}

/** The handoff, finished: the baton runs its lane, the ring lights and the tick draws. */
function BatonRun() {
  return (
    <svg aria-hidden viewBox="0 0 260 56" className="block w-full max-w-[290px]">
      <path className="run-lane" d="M6 28H196" pathLength={1} stroke="#6f9482" strokeWidth={2} strokeLinecap="round" />
      <g className="run-baton">
        <rect x="140" y="21" width="52" height="14" rx="7" fill="#7f93f5" />
        <rect x="174" y="21" width="8" height="14" fill="var(--color-handoff)" />
      </g>
      <circle className="run-ring" cx="226" cy="28" r="24" fill="var(--color-lime)" />
      <path
        className="run-tick"
        d="M215 28.5l8 8 14-16"
        pathLength={1}
        fill="none"
        stroke="#19392f"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="phone-hero">
      <h1>{title}</h1>
      <p className="mt-3 text-[#e0e8dd]">{children}</p>
    </div>
  );
}
