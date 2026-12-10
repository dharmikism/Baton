"use client";

import { useMemo, useState } from "react";
import { CrisisCard } from "@/components/CrisisCard";
import { Pipeline } from "@/components/Pipeline";
import { ScrubDiff } from "@/components/ScrubDiff";
import { Card, DaysPill, DemoLabel, RerouteNote, ShieldBadge, TopBar, btn } from "@/components/ui";
import { CATEGORY_LABELS, REFERRER_ROLES, type ReferrerRole } from "@/lib/categories";
import { crisisMatches } from "@/lib/crisis";
import type { TriageOutput, TriageSource } from "@/lib/schemas";
import { scrub, type ScrubResult } from "@/lib/scrub";
import { SEED_MESSAGES } from "@/lib/seeds";
import { MAX_TAGS, TAGS, TAG_IDS, type TagId } from "@/lib/tags";
import { usePoll } from "@/lib/use-poll";
import type { ReferrerView, StopView } from "@/lib/server/views";

interface TriageResponse {
  triage: TriageOutput;
  source: TriageSource;
  routes: StopView[];
  crisis: boolean;
  /** The text the routes were built from: the scrubbed message, or the tags in words. */
  text: string;
  ms: number;
  aiMs: number;
  rankMs: number;
}

type Mode = "text" | "tags";

type Phase = "idle" | "routing" | "routed" | "sending" | "sent";

const SOURCE_LABEL: Record<TriageSource, string> = {
  ai: "Needs labelled by Claude · routes chosen by code",
  demo_cache: "Needs from the demo cache (offline-safe) · routes chosen by code",
  rules_fallback: "Needs from the keyword rules (AI unavailable) · routes chosen by code",
  tags: "Needs from your taps, no AI and no text sent · routes chosen by code",
};

export default function StaffPage() {
  const [role, setRole] = useState<ReferrerRole>("Professor");
  const [mode, setMode] = useState<Mode>("text");
  const [text, setText] = useState("");
  const [tags, setTags] = useState<TagId[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [crisis, setCrisis] = useState<{ matched: string[]; ms: number } | null>(null);
  const [timing, setTiming] = useState<{ scrubMs: number; gateMs: number } | null>(null);
  const [frozen, setFrozen] = useState<ScrubResult | null>(null);
  const [result, setResult] = useState<TriageResponse | null>(null);
  const [reply, setReply] = useState("");
  const [referral, setReferral] = useState<{ id: string; link: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const live = useMemo(() => scrub(text), [text]);
  const shown = frozen ?? live;
  const { data: status } = usePoll<ReferrerView>(referral ? `/api/referrals/${referral.id}` : null);

  function reset(keepText = false) {
    setPhase("idle");
    setCrisis(null);
    setTiming(null);
    setFrozen(null);
    setResult(null);
    setReply("");
    setReferral(null);
    setError(null);
    if (!keepText) {
      setText("");
      setTags([]);
    }
  }

  function toggleTag(id: TagId) {
    setTags((cur) => (cur.includes(id) ? cur.filter((t) => t !== id) : cur.length < MAX_TAGS ? [...cur, id] : cur));
  }

  const ready = mode === "text" ? text.trim().length > 0 : tags.length > 0;

  async function route() {
    if (!ready) return;
    // 1. Crisis gate: deterministic and local, before anything leaves the browser.
    const t0 = performance.now();
    const matched = mode === "text" ? crisisMatches(text) : tags.includes("seems_unsafe") ? [TAGS.seems_unsafe.label] : [];
    const gateMs = performance.now() - t0;
    setCrisis(matched.length ? { matched, ms: gateMs } : null);

    // 2. Scrub: only the scrubbed text is ever sent. In tag mode, only the tag ids.
    const t1 = performance.now();
    const s = mode === "text" ? scrub(text) : null;
    setTiming({ scrubMs: performance.now() - t1, gateMs });
    setFrozen(s);
    setPhase("routing");
    setError(null);
    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s ? { scrubbedText: s.scrubbed, role } : { tags, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Routing failed");
      const r = json as TriageResponse;
      setResult(r);
      setReply(r.triage.reply_draft);
      if (r.crisis && !matched.length) setCrisis({ matched: [], ms: 0 });
      setPhase("routed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Routing failed");
      setPhase("idle");
      setFrozen(null);
    }
  }

  async function send() {
    if (!result) return;
    setPhase("sending");
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scrubbedText: result.text,
          role,
          triage: result.triage,
          source: result.source,
          replyText: reply,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Send failed");
      setReferral(json);
      setPhase("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Send failed");
      setPhase("routed");
    }
  }

  async function copyReply() {
    try {
      await navigator.clipboard.writeText(reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; the text is still selectable */
    }
  }

  const locked = phase !== "idle";
  // Screen readers hear each change of state without hunting for it.
  const announcement =
    phase === "routing"
      ? "Routing"
      : phase === "routed" && result
        ? `${result.routes.length} routes suggested`
        : phase === "sent"
          ? `Referral ${status?.status ?? "sent"}`
          : "";

  return (
    <div className="min-h-screen">
      <TopBar
        title="Staff"
        right={
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            Names, IDs and contacts removed before AI
          </span>
        }
      />

      <Pipeline
        data={{
          phase,
          tagMode: mode === "tags",
          removed: frozen?.removed ?? 0,
          scrubMs: timing?.scrubMs ?? null,
          gateMs: timing?.gateMs ?? null,
          crisis: !!crisis,
          source: result?.source ?? null,
          aiMs: result?.aiMs ?? null,
          rankMs: result?.rankMs ?? null,
          stops: result?.routes.length ?? null,
          status: phase === "sent" ? (status?.status ?? "sent") : null,
        }}
      />

      <main className="mx-auto grid max-w-6xl gap-6 px-5 py-6 lg:grid-cols-[1fr_1.1fr]">
        {/* Left: intake */}
        <section className="space-y-4">
          <Card>
            <h1 className="text-xl font-bold tracking-tight">A student told you something. Route it in 20 seconds.</h1>
            <p className="mt-1 text-sm text-muted">
              Paste their message. Names, roll numbers, emails and phone numbers are removed in this browser before
              anything is sent.
            </p>

            <label className="mt-4 block text-sm font-medium" htmlFor="role">
              Your role
            </label>
            <select
              id="role"
              value={role}
              disabled={locked}
              onChange={(e) => setRole(e.target.value as ReferrerRole)}
              className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2"
            >
              {REFERRER_ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>

            <div role="group" aria-label="How to describe it" className="mt-4 grid grid-cols-2 rounded-xl bg-paper p-1 text-sm">
              {(
                [
                  ["text", "Paste their message"],
                  ["tags", "Tap what you noticed"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  disabled={locked}
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-3 py-1.5 font-medium transition ${mode === m ? "bg-card shadow-sm" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "tags" ? (
              <TagPicker tags={tags} onToggle={toggleTag} locked={locked} />
            ) : (
              <>
            <label className="mt-4 block text-sm font-medium" htmlFor="msg">
              The student's message
            </label>
            <textarea
              id="msg"
              value={text}
              readOnly={locked}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder="Paste what the student wrote or said…"
              className="mt-1 w-full resize-y rounded-xl border border-line bg-card px-3 py-2 leading-relaxed read-only:bg-paper"
            />

            {!locked && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">Demo messages:</span>
                {SEED_MESSAGES.map((m) => (
                  <button
                    key={m.id}
                    className="rounded-full border border-line px-3 py-1 hover:bg-paper"
                    onClick={() => {
                      setText(m.text);
                      setRole(m.role);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
              </>
            )}

            <div className="mt-4 flex items-center gap-3">
              {phase === "idle" ? (
                <button className={btn.primary} onClick={route} disabled={!ready}>
                  Route →
                </button>
              ) : (
                <button className={btn.secondary} onClick={() => reset()}>
                  New referral
                </button>
              )}
              {error && (
                <span role="alert" className="text-sm text-danger">
                  {error}
                </span>
              )}
            </div>
          </Card>

          {mode === "text" && text.trim() && <ScrubDiff result={shown} sent={locked} />}
          {mode === "tags" && tags.length > 0 && <TagsSent tags={tags} sent={locked} />}
        </section>

        {/* Right: crisis, routes, reply, status */}
        <section className="space-y-4" aria-label="Routes and status">
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {crisis && (
            <div>
              <CrisisCard matched={crisis.matched} />
              {crisis.matched.length > 0 && (
                <p className="mt-1 text-right text-xs text-muted">Gate ran in {crisis.ms.toFixed(1)} ms, no network.</p>
              )}
            </div>
          )}

          {phase === "idle" && !crisis && <EmptyState />}

          {phase === "routing" && <Routing />}

          {result && phase !== "routing" && phase !== "sent" && (
            <>
              <Card>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-bold">Suggested routes</h2>
                  <span className="text-xs text-muted">Ranked by which deadline closes first</span>
                </div>
                <ol className="mt-3 space-y-3">
                  {result.routes.map((r) => (
                    <RouteCard key={r.serviceId} stop={r} />
                  ))}
                </ol>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {result.triage.needs.map((n) => (
                    <span key={n.category} className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted" title={n.evidence}>
                      {CATEGORY_LABELS[n.category]} · “{n.evidence}”
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted">{SOURCE_LABEL[result.source]}</p>
              </Card>

              <Card>
                <h2 className="text-lg font-bold" id="reply-label">
                  Your reply
                </h2>
                <p className="text-sm text-muted">Drafted in your voice. Edit it, then send it with the student's private link.</p>
                <textarea
                  aria-labelledby="reply-label"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={4}
                  className="mt-3 w-full rounded-xl border border-line px-3 py-2 leading-relaxed"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btn.primary} onClick={send} disabled={phase === "sending" || !reply.trim()}>
                    {phase === "sending" ? "Sending…" : "Send to student"}
                  </button>
                  <button className={btn.secondary} onClick={copyReply}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <p className="mt-3 text-xs text-muted">
                  After you send, you'll only see the status. You won't see which offices the student picks or what they share.
                </p>
              </Card>
            </>
          )}

          {phase === "sent" && referral && <StatusPanel status={status} link={referral.link} />}
        </section>
      </main>
    </div>
  );
}

function RouteCard({ stop }: { stop: StopView }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line p-3">
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">
        {stop.rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{stop.service.name}</span>
          {stop.optional && <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">Optional</span>}
        </div>
        <p className="text-sm text-muted">{stop.service.office}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <ShieldBadge shield={stop.service.shield} />
          <DaysPill days={stop.deadline ? stop.deadline.daysLeft : null} />
        </div>
        {stop.deadline && <p className="mt-1 text-xs text-muted">{stop.deadline.label}. {stop.deadline.consequence}.</p>}
        {stop.rerouteReason && <RerouteNote text={`Relay: ${stop.rerouteReason}, so this stop goes to its backup.`} />}
      </div>
    </li>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">
      <p className="font-medium text-ink">Routes appear here</p>
      <p className="mt-1 text-sm">Up to three offices, ranked by which deadline closes first, with a reply you can send.</p>
      <DemoLabel className="mt-4 block" />
    </div>
  );
}

function TagPicker({ tags, onToggle, locked }: { tags: TagId[]; onToggle: (t: TagId) => void; locked: boolean }) {
  return (
    <fieldset className="mt-4">
      <legend className="text-sm font-medium">
        What did you notice? <span className="font-normal text-muted">Up to {MAX_TAGS}, most important first</span>
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {TAG_IDS.map((id) => {
          const on = tags.includes(id);
          const full = !on && tags.length >= MAX_TAGS;
          return (
            <button
              key={id}
              aria-pressed={on}
              disabled={locked || full}
              onClick={() => onToggle(id)}
              className={`rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-40 ${
                on
                  ? id === "seems_unsafe"
                    ? "border-danger bg-danger text-white"
                    : "border-accent bg-accent text-white"
                  : "border-line bg-card hover:border-accent"
              }`}
            >
              {on && <span className="mr-1 font-bold">{tags.indexOf(id) + 1}</span>}
              {TAGS[id].label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">No free text. Only these taps leave the browser, and no AI is used.</p>
    </fieldset>
  );
}

function TagsSent({ tags, sent }: { tags: TagId[]; sent: boolean }) {
  return (
    <Card className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{sent ? "What left this browser" : "What will be sent"}</h2>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">No text at all</span>
      </div>
      <p className="font-mono text-sm">{JSON.stringify({ tags })}</p>
      <p className="text-xs text-muted">No names, no message, nothing the student said. Just {tags.length} tap{tags.length === 1 ? "" : "s"}.</p>
    </Card>
  );
}

function Routing() {
  return (
    <Card className="flex items-center gap-3">
      <span aria-hidden className="h-3 w-3 animate-ping rounded-full bg-accent" />
      <span className="font-medium">Routing…</span>
      <span className="text-sm text-muted">Labelling needs, then matching services in code</span>
    </Card>
  );
}

const STEPS = [
  { key: "sent", label: "Sent" },
  { key: "opened", label: "Opened" },
  { key: "connected", label: "Connected" },
] as const;

function StatusPanel({ status, link }: { status: ReferrerView | null; link: string }) {
  const current = status?.status ?? "sent";
  const idx = current === "declined" ? 1 : STEPS.findIndex((s) => s.key === current);
  const connected = current === "connected";

  const elapsed =
    status?.connectedAt && status.createdAt
      ? Math.round((Date.parse(status.connectedAt) - Date.parse(status.createdAt)) / 1000)
      : null;

  return (
    <Card className={connected ? "border-accent" : ""}>
      <h2 className="text-lg font-bold">Referral status</h2>
      {connected ? (
        <div className="animate-pop my-6 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent text-4xl text-white">✓</div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-accent">Connected</p>
          <p className="mt-1 text-muted">The student booked with the right office. That's all you need to know.</p>
          <div className="mt-5 grid grid-cols-2 gap-3 text-left">
            <Stat label="Times the student retold their story" value="0" />
            <Stat label="Time to the right office" value={elapsed !== null ? fmtDuration(elapsed) : "–"} />
          </div>
          {status && <Timeline status={status} />}
        </div>
      ) : current === "declined" ? (
        <p className="my-6 text-center text-muted">
          The student chose not to go ahead for now. Nothing was shared with any office.
        </p>
      ) : (
        <p className="my-4 text-muted">
          {current === "opened" ? "The student opened the link and is choosing what to share." : "Waiting for the student to open the link."}
        </p>
      )}
      <ol className="flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex flex-1 items-center gap-2">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                i <= idx ? "bg-accent text-white" : "bg-paper text-muted"
              }`}
            >
              {i < idx || connected ? "✓" : i + 1}
            </span>
            <span className={`text-sm ${i <= idx ? "font-semibold" : "text-muted"}`}>
              {current === "declined" && s.key === "connected" ? "Declined" : s.label}
            </span>
            {i < STEPS.length - 1 && <span className={`h-0.5 flex-1 ${i < idx ? "bg-accent" : "bg-line"}`} />}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-muted">
        Demo: the link went to the phone inbox.{" "}
        <a href={link} target="_blank" className="underline">
          Open the student page here
        </a>
        .
      </p>
    </Card>
  );
}

/** Sent 0:00 → Opened +0:12 → Connected +0:48. Times only, never what was chosen. */
function Timeline({ status }: { status: ReferrerView }) {
  const t0 = Date.parse(status.createdAt);
  const at = (iso: string | null) => (iso ? `+${fmtClock((Date.parse(iso) - t0) / 1000)}` : "–");
  const points = [
    { label: "Sent", time: "0:00" },
    { label: "Opened", time: at(status.openedAt) },
    { label: "Connected", time: at(status.connectedAt) },
  ];
  return (
    <ol className="mt-4 flex items-center justify-center gap-2 text-sm" aria-label="Timeline">
      {points.map((p, i) => (
        <li key={p.label} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="h-0.5 w-8 bg-accent" />}
          <span className="rounded-full bg-accent-soft px-3 py-1">
            <span className="font-semibold text-accent">{p.label}</span>{" "}
            <span className="font-mono tabular-nums text-muted">{p.time}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function fmtClock(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper p-3">
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function fmtDuration(s: number): string {
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${s % 60} s`;
}
