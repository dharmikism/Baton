"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CrisisCard } from "@/components/CrisisCard";
import { Pipeline } from "@/components/Pipeline";
import { ScrubDiff } from "@/components/ScrubDiff";
import { Card, DaysPill, DemoLabel, RerouteNote, ShieldBadge, TopBar, btn } from "@/components/ui";
import { CATEGORY_LABELS, FRIEND_ROLE, type IntakeRole } from "@/lib/categories";
import { crisisMatches } from "@/lib/crisis";
import type { TriageOutput, TriageSource } from "@/lib/schemas";
import { scrub, type ScrubResult } from "@/lib/scrub";
import { SEED_MESSAGES } from "@/lib/seeds";
import { MAX_TAGS, TAGS, TAG_IDS, type TagId } from "@/lib/tags";
import { relayEmit } from "@/lib/relay-channel";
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
  /** Routing memory: staff-verified office per need. Sent back with the referral. */
  prefer: Record<string, string>;
  memory: MemoryView | null;
}

interface MemoryView {
  matches: {
    phrase: string;
    category: keyof typeof CATEGORY_LABELS;
    office: string;
    service: string;
    confirmations: number;
    solution: { label: string; count: number } | null;
    similarity: number;
    simulated: boolean;
  }[];
  uncovered: (keyof typeof CATEGORY_LABELS)[];
  matcher: "semantic" | "words";
  activePatterns: number;
  ms: number;
}

type Mode = "text" | "tags";

type Phase = "idle" | "routing" | "routed" | "sending" | "sent";

/** Client-side moments, so "message to booked slot" never mixes two clocks. */
interface Clock {
  /** When Find help was pressed. */
  routedAt: number;
  /** When the link was created, measured from routedAt, in seconds. */
  sentAfter: number | null;
}

const SOURCE_LABEL: Record<TriageSource, string> = {
  ai: "Needs labelled by AI · routes chosen by code",
  demo_cache: "Needs from the demo cache (offline-safe) · routes chosen by code",
  rules_fallback: "Needs from the keyword rules (AI unavailable) · routes chosen by code",
  tags: "Needs from your taps, no AI and no text sent · routes chosen by code",
  memory: "Needs matched to staff-verified cases, no AI call · routes chosen by code",
};

const ROLE_CHIPS: { role: IntakeRole; icon: string; label: string }[] = [
  { role: "Professor", icon: "🎓", label: "Professor" },
  { role: "Teaching assistant", icon: "📘", label: "TA" },
  { role: "Hostel warden", icon: "🏠", label: "Warden" },
  { role: "Club or sports mentor", icon: "🏅", label: "Club or sports mentor" },
  { role: "Peer mentor", icon: "🤝", label: "Peer mentor" },
  { role: "Staff member", icon: "🗂️", label: "Other staff" },
  { role: FRIEND_ROLE, icon: "💛", label: "Their friend" },
];

/** Shows which staff-verified cases steered the routes, and whether the AI was still asked. */
function MemoryNote({ memory, answered }: { memory: MemoryView; answered: boolean }) {
  const n = memory.matches.length;
  return (
    <div className="mt-3 rounded-xl border border-accent/30 bg-accent-soft/40 p-3 text-sm">
      <p className="font-semibold">
        🧭 Matched {n} staff-verified case{n === 1 ? "" : "s"}
        <span className="font-normal text-muted">
          {" "}
          · {answered ? `no AI call · ${memory.ms} ms` : "AI still asked"}
        </span>
      </p>
      <ul className="mt-1.5 space-y-1">
        {memory.matches.map((m) => (
          <li key={m.phrase} className="text-xs text-muted">
            <span className="text-ink">{CATEGORY_LABELS[m.category]}</span> → {m.office}, like “{m.phrase}” ·
            confirmed by {m.confirmations} referrals{m.simulated ? " (simulated)" : ""}
            {m.solution && <> · what helped: <span className="text-ink">{m.solution.label}</span></>}
          </li>
        ))}
      </ul>
      {!answered && memory.uncovered.length > 0 && (
        <p className="mt-1.5 text-xs text-muted">
          Memory didn&apos;t cover {memory.uncovered.map((c) => CATEGORY_LABELS[c].toLowerCase()).join(", ")}, so the
          AI labelled the message and memory only chose the office.
        </p>
      )}
    </div>
  );
}

export function Intake({ initialRole = "Professor" }: { initialRole?: IntakeRole }) {
  const [role, setRole] = useState<IntakeRole>(initialRole);
  // A friend's words are someone else's secret, so Friend mode starts with taps: no text at all.
  const [mode, setMode] = useState<Mode>(initialRole === FRIEND_ROLE ? "tags" : "text");
  const [text, setText] = useState("");
  const [tags, setTags] = useState<TagId[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [crisis, setCrisis] = useState<{ matched: string[]; ms: number } | null>(null);
  const [timing, setTiming] = useState<{ scrubMs: number; gateMs: number } | null>(null);
  const [frozen, setFrozen] = useState<ScrubResult | null>(null);
  const [result, setResult] = useState<TriageResponse | null>(null);
  const [reply, setReply] = useState("");
  const [referral, setReferral] = useState<{ id: string; link: string } | null>(null);
  const [clock, setClock] = useState<Clock | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const friend = role === FRIEND_ROLE;
  const live = useMemo(() => scrub(text), [text]);
  const shown = frozen ?? live;
  const { data: status } = usePoll<ReferrerView>(referral ? `/api/referrals/${referral.id}` : null);

  // Start loading the routing-memory model before the first message arrives.
  useEffect(() => {
    fetch("/api/memory").catch(() => {});
  }, []);

  // Friends see their own example first.
  const orderedSeeds = friend
    ? [...SEED_MESSAGES].sort((a, b) => Number(b.role === FRIEND_ROLE) - Number(a.role === FRIEND_ROLE))
    : SEED_MESSAGES;

  function reset(keepText = false) {
    relayEmit({ type: "reset" });
    setPhase("idle");
    setCrisis(null);
    setTiming(null);
    setFrozen(null);
    setResult(null);
    setReply("");
    setReferral(null);
    setClock(null);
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
    const routedAt = Date.now();
    setClock({ routedAt, sentAfter: null });
    // 1. Crisis gate: deterministic and local, before anything leaves the browser.
    const t0 = performance.now();
    const matched = mode === "text" ? crisisMatches(text) : tags.includes("seems_unsafe") ? [TAGS.seems_unsafe.label] : [];
    const gateMs = performance.now() - t0;
    setCrisis(matched.length ? { matched, ms: gateMs } : null);

    // 2. Scrub: only the scrubbed text is ever sent. In tag mode, only the tag ids.
    const t1 = performance.now();
    const s = mode === "text" ? scrub(text) : null;
    const scrubMs = performance.now() - t1;
    setTiming({ scrubMs, gateMs });
    relayEmit({
      type: "route",
      at: routedAt,
      removed: s?.removed ?? 0,
      scrubMs,
      gateMs,
      crisis: matched.length > 0,
      tagMode: !s,
      role,
    });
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
      relayEmit({
        type: "routed",
        source: r.source,
        aiMs: r.aiMs,
        rankMs: r.rankMs,
        stops: r.routes.length,
        needs: r.triage.needs.length,
        crisis: r.crisis || matched.length > 0,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Routing failed");
      setPhase("idle");
      setFrozen(null);
      setClock(null);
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
          prefer: result.prefer,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Send failed");
      setReferral(json);
      const sentAfter = clock ? (Date.now() - clock.routedAt) / 1000 : 0;
      setClock((c) => (c ? { ...c, sentAfter } : c));
      relayEmit({ type: "sent", id: json.id, sentAfter });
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
      ? "Finding the right help"
      : phase === "routed" && result
        ? `${result.routes.length} places that can help`
        : phase === "sent"
          ? `Referral ${status?.status ?? "sent"}`
          : "";

  return (
    <div className="campus min-h-screen">
      <TopBar
        title={friend ? "Friend" : "Staff"}
        right={
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            🛡️ Names, IDs and contacts removed before AI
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
          <Card className="p-6">
            <div className="intake-intro">
            <h1>{friend ? "Be there for a friend." : "Help a student take the next step."}</h1>
            <p>
              {friend
                ? "Find words to say and a private link to pass on. Your friend chooses whether to share anything with an office."
                : "Start with what they told you. You’ll get a reply to share and a few campus options for the student to choose from."}
            </p>
            </div>

            <Step n={1} title="Who are you to them?">
              <div role="group" aria-label="Your role" className="flex flex-wrap gap-2">
                {ROLE_CHIPS.map((c) => {
                  const on = role === c.role;
                  return (
                    <button
                      key={c.role}
                      aria-pressed={on}
                      disabled={locked}
                      onClick={() => {
                        setRole(c.role);
                        if (c.role === FRIEND_ROLE && !text.trim()) setMode("tags");
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-60 ${
                        on ? "border-accent bg-accent text-white shadow-sm" : "border-line bg-card hover:border-accent"
                      }`}
                    >
                      <span aria-hidden>{c.icon}</span>
                      {c.label}
                    </button>
                  );
                })}
              </div>
              {friend && (
                <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">
                  💛 Thanks for looking out for them. You'll never see which offices they pick or what they share.
                </p>
              )}
            </Step>

            <Step n={2} title="What did they tell you?">
              <div role="group" aria-label="How to describe it" className="grid grid-cols-2 rounded-xl bg-paper p-1 text-sm">
                {(
                  [
                    ["text", "✍️ Paste their message"],
                    ["tags", friend ? "👆 Tap what you noticed · safest" : "👆 Tap what you noticed"],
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
                  {friend && (
                    <p className="mt-3 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-sm text-warn">
                      🤝 These are your friend's words. Only paste them if they're OK with it. Not sure?{" "}
                      <button className="font-semibold underline" onClick={() => setMode("tags")} disabled={locked}>
                        Use taps instead
                      </button>
                      : nothing they wrote leaves this device.
                    </p>
                  )}
                  <label className="sr-only" htmlFor="msg">
                    {friend ? "Your friend's message" : "The student's message"}
                  </label>
                  <textarea
                    id="msg"
                    value={text}
                    readOnly={locked}
                    onChange={(e) => setText(e.target.value)}
                    rows={6}
                    placeholder={
                      friend
                        ? "Paste their text, or write what they told you in your own words…"
                        : "Paste what the student wrote or said…"
                    }
                    className="mt-3 w-full resize-y rounded-xl border border-line bg-card px-3 py-2 leading-relaxed read-only:bg-paper"
                  />
                  <p className="mt-1 text-xs text-muted">
                    🧽 Names, roll numbers, emails and phone numbers come off in this browser, before anything is sent.
                  </p>

                  {!locked && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-muted">Try an example:</span>
                      {orderedSeeds.map((m) => (
                        <button
                          key={m.id}
                          className="rounded-full border border-dashed border-line px-3 py-1 hover:border-accent hover:bg-accent-soft"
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
            </Step>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {phase === "idle" ? (
                <button className={`${btn.primary} px-5 py-3 text-base`} onClick={route} disabled={!ready}>
                  Find the right help →
                </button>
              ) : (
                <button className={btn.secondary} onClick={() => reset()}>
                  ↺ Start a new one
                </button>
              )}
              {phase === "idle" && !ready && (
                <span className="text-sm text-muted">{mode === "text" ? "Paste a message to begin" : "Tap at least one"}</span>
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
              <CrisisCard matched={crisis.matched} audience={friend ? "friend" : "staff"} />
              {crisis.matched.length > 0 && (
                <p className="mt-1 text-right text-xs text-muted">Gate ran in {crisis.ms.toFixed(1)} ms, no network.</p>
              )}
            </div>
          )}

          {phase === "idle" && !crisis && <EmptyState friend={friend} />}

          {phase === "routing" && <Routing />}

          {result && phase !== "routing" && phase !== "sent" && (
            <>
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-bold">
                    {result.routes.length === 1 ? "1 place that can help" : `${result.routes.length} places that can help`}
                  </h2>
                  <span className="text-xs text-muted">Soonest deadline first</span>
                </div>
                <ol className="mt-3 space-y-3">
                  {result.routes.map((r) => (
                    <RouteCard key={r.serviceId} stop={r} />
                  ))}
                </ol>
                {result.memory && result.memory.matches.length > 0 && (
                  <MemoryNote memory={result.memory} answered={result.source === "memory"} />
                )}
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-muted hover:text-ink">What Baton picked up on</summary>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {result.triage.needs.map((n) => (
                      <span key={n.category} className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
                        {CATEGORY_LABELS[n.category]} · “{n.evidence}”
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">{SOURCE_LABEL[result.source]}</p>
                </details>
              </Card>

              <Card>
                <h2 className="text-lg font-bold" id="reply-label">
                  {friend ? "💬 Words you could say" : "✉️ Your reply"}
                </h2>
                <p className="text-sm text-muted">
                  {friend
                    ? "Say it in person or send it as a text. Change anything that doesn't sound like you."
                    : "Drafted in your voice. Edit it, then send it with the student's private link."}
                </p>
                <textarea
                  aria-labelledby="reply-label"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={4}
                  className="mt-3 w-full rounded-xl border border-line px-3 py-2 leading-relaxed"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btn.primary} onClick={send} disabled={phase === "sending" || !reply.trim()}>
                    {phase === "sending" ? "Making the link…" : friend ? "Get the link to pass on" : "Send to student"}
                  </button>
                  <button className={btn.secondary} onClick={copyReply}>
                    {copied ? "Copied ✓" : "Copy words"}
                  </button>
                </div>
                <p className="mt-3 text-xs text-muted">
                  🔒 After this you only see whether it's opened and connected. Never which offices{" "}
                  {friend ? "your friend picks" : "the student picks"} or what they share.
                </p>
              </Card>
            </>
          )}

          {phase === "sent" && referral && (
            <StatusPanel status={status} link={referral.link} clock={clock} friend={friend} words={reply} />
          )}
        </section>
      </main>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="mt-6">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
          {n}
        </span>
        {title}
      </p>
      {children}
    </div>
  );
}

function RouteCard({ stop }: { stop: StopView }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line p-3">
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
        {stop.rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{stop.service.name}</span>
          {stop.optional && <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">Optional</span>}
        </div>
        <p className="text-sm text-muted">
          {stop.service.office} · {stop.service.blurb}
        </p>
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

function EmptyState({ friend }: { friend: boolean }) {
  const steps = [
    { icon: "🧽", title: "Names come off first", body: "Right here in your browser, before anything is sent." },
    { icon: "🧭", title: "Up to three places that can help", body: "Real campus offices, the soonest deadline first." },
    {
      icon: friend ? "💬" : "✉️",
      title: friend ? "Words to say, and a link to pass on" : "A warm reply, drafted for you",
      body: friend ? "You're not reporting anyone. You're just pointing the way." : "Edit it, send it, done.",
    },
    { icon: "🙋", title: friend ? "Your friend decides" : "The student decides", body: "They choose what each office may see, then book." },
  ];
  return (
    <div className="rounded-2xl border border-dashed border-line bg-card/50 p-6">
      <p className="text-lg font-semibold">What happens next</p>
      <ol className="mt-4 space-y-4">
        {steps.map((s) => (
          <li key={s.title} className="flex gap-3">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-xl">
              {s.icon}
            </span>
            <span>
              <span className="block font-medium">{s.title}</span>
              <span className="text-sm text-muted">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>
      <DemoLabel className="mt-5 block" />
    </div>
  );
}

function TagPicker({ tags, onToggle, locked }: { tags: TagId[]; onToggle: (t: TagId) => void; locked: boolean }) {
  return (
    <fieldset className="mt-3">
      <legend className="text-sm text-muted">Up to {MAX_TAGS}, most important first</legend>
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
      <span className="font-medium">Finding the right help…</span>
      <span className="text-sm text-muted">Labelling needs, then matching real services in code</span>
    </Card>
  );
}

const STEPS = [
  { key: "sent", label: "Sent" },
  { key: "opened", label: "Opened" },
  { key: "connected", label: "Booked" },
] as const;

function StatusPanel({
  status,
  link,
  clock,
  friend,
  words,
}: {
  status: ReferrerView | null;
  link: string;
  clock: Clock | null;
  friend: boolean;
  words: string;
}) {
  const current = status?.status ?? "sent";
  const idx = current === "declined" ? 1 : STEPS.findIndex((s) => s.key === current);
  const connected = current === "connected";

  // Message to booked slot = (Find help → link made, on this device) + (link made → booked, on the server).
  const sinceSent = (iso: string | null) =>
    iso && status && clock?.sentAfter != null ? clock.sentAfter + (Date.parse(iso) - Date.parse(status.createdAt)) / 1000 : null;
  const total = connected ? sinceSent(status?.connectedAt ?? null) : null;

  return (
    <Card className={connected ? "border-accent" : ""}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold">{friend ? "Your friend's link" : "Referral status"}</h2>
        {clock && <SlotClock routedAt={clock.routedAt} frozen={total} />}
      </div>

      {connected ? (
        <div className="animate-pop my-6 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent text-4xl text-white">✓</div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-accent">Connected</p>
          <p className="mt-1 text-muted">
            {friend
              ? "Your friend booked with someone who can help. You did a good thing."
              : "The student booked with the right office. That's all you need to know."}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 text-left">
            <Stat label="From message to a booked slot" value={total !== null ? fmtDuration(total) : "–"} />
            <Stat label="Times the student had to retell their story" value="0" />
          </div>
          <p className="mt-2 text-xs text-muted">
            Zero by design: one private link carries the story to every office. Slots come from a demo calendar; a pilot
            connects real ones.
          </p>
          {status && clock?.sentAfter != null && <Timeline status={status} sentAfter={clock.sentAfter} />}
        </div>
      ) : current === "declined" ? (
        <p className="my-6 text-center text-muted">
          {friend ? "Your friend" : "The student"} chose not to go ahead for now. Nothing was shared with any office. The link
          still works if they change their mind.
        </p>
      ) : (
        <>
          <p className="my-4 text-muted">
            {current === "opened"
              ? `${friend ? "Your friend" : "The student"} opened the link and is choosing what to share.`
              : friend
                ? "Pass the link on with your words. It's private to them and works for 7 days."
                : "Waiting for the student to open the link."}
          </p>
          {friend && <PassItOn link={link} words={words} />}
        </>
      )}

      {!connected && (
        <ol className="mt-2 flex items-center gap-2">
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
      )}
      <p className="mt-4 text-xs text-muted">
        Demo: the link also went to the phone inbox.{" "}
        <a href={link} target="_blank" className="underline">
          Open the student page here
        </a>
        .
      </p>
    </Card>
  );
}

/** The friend's hand-off: their words plus the private link, ready to paste or share. */
function PassItOn({ link, words }: { link: string; words: string }) {
  const [done, setDone] = useState<"copied" | "shared" | null>(null);
  const [url, setUrl] = useState(link);
  useEffect(() => {
    const id = setTimeout(() => setUrl(new URL(link, window.location.origin).toString()), 0);
    return () => clearTimeout(id);
  }, [link]);
  const message = `${words}\n\n${url}`;

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ text: message });
        setDone("shared");
      } else {
        await navigator.clipboard.writeText(message);
        setDone("copied");
      }
    } catch {
      /* cancelled or blocked; the text below is still selectable */
    }
  }

  return (
    <div className="mb-4 rounded-xl border border-accent/30 bg-accent-soft p-3">
      <p className="whitespace-pre-wrap text-sm">{words}</p>
      <p className="mt-2 break-all font-mono text-xs text-accent">{url}</p>
      <button className={`${btn.primary} mt-3`} onClick={share}>
        {done === "shared" ? "Shared ✓" : done === "copied" ? "Copied words and link ✓" : "Share words and link"}
      </button>
    </div>
  );
}

/** A live stopwatch from Find help to a booked slot. Freezes when the student books. */
function SlotClock({ routedAt, frozen }: { routedAt: number; frozen: number | null }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (frozen !== null) return;
    const id = setInterval(() => setElapsed((Date.now() - routedAt) / 1000), 250);
    return () => clearInterval(id);
  }, [routedAt, frozen]);
  const s = frozen ?? elapsed;
  return (
    <div
      className={`rounded-xl px-3 py-1.5 text-right ${frozen !== null ? "bg-accent text-white" : "bg-paper"}`}
      aria-label={`Message to booked slot: ${fmtClock(s)}`}
    >
      <p className="font-mono text-2xl font-bold tabular-nums leading-none">⏱ {fmtClock(s)}</p>
      <p className={`mt-0.5 text-[11px] ${frozen !== null ? "text-white/80" : "text-muted"}`}>
        {frozen !== null ? "message → booked slot" : "since the message"}
      </p>
    </div>
  );
}

/** Message 0:00 → Sent +0:09 → Opened +0:13 → Booked +0:36. Times only, never what was chosen. */
function Timeline({ status, sentAfter }: { status: ReferrerView; sentAfter: number }) {
  const t0 = Date.parse(status.createdAt);
  const at = (iso: string | null) => (iso ? `+${fmtClock(sentAfter + (Date.parse(iso) - t0) / 1000)}` : "–");
  const points = [
    { label: "Message", time: "0:00" },
    { label: "Sent", time: `+${fmtClock(sentAfter)}` },
    { label: "Opened", time: at(status.openedAt) },
    { label: "Booked", time: at(status.connectedAt) },
  ];
  return (
    <ol className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 text-sm" aria-label="Timeline">
      {points.map((p, i) => (
        <li key={p.label} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="h-0.5 w-3 bg-accent" />}
          <span className="whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-1">
            <span className="font-semibold text-accent">{p.label}</span>{" "}
            <span className="font-mono tabular-nums text-muted">{p.time}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function fmtClock(s: number): string {
  const whole = Math.max(0, Math.floor(s));
  const m = Math.floor(whole / 60);
  return `${m}:${String(whole % 60).padStart(2, "0")}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper p-3">
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function fmtDuration(seconds: number): string {
  const s = Math.floor(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${s % 60} s`;
}

