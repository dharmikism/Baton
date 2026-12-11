"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BatonMark } from "@/components/ui";
import type { Shield } from "@/lib/catalog";
import { relayListen, type RelayEvent } from "@/lib/relay-channel";
import { usePoll } from "@/lib/use-poll";

/**
 * The Relay: one disclosure, drawn as a baton moving down a line.
 * Steps inside the laptop come over a same-browser channel from the intake
 * screen (instant, offline); the phone and the offices come from the server.
 * Only counts, timings, office names and field labels appear here.
 */

interface RelayOffice {
  office: string;
  service: string;
  shield: Shield;
  fields: string[];
  checkedIn: boolean;
}
interface RelayReferral {
  id: string;
  role: string;
  status: "sent" | "opened" | "connected" | "declined";
  source: string;
  stops: number;
  createdAt: string;
  openedAt: string | null;
  connectedAt: string | null;
  offices: RelayOffice[];
}

type RouteEv = Extract<RelayEvent, { type: "route" }>;
type RoutedEv = Extract<RelayEvent, { type: "routed" }>;

// Geometry, in the 1600 × 640 drawing's own units.
const W = 1600;
const H = 640;
const Y = 300;
const XS = [90, 235, 380, 545, 710, 880, 1040];
const OFFICE_X = 1190;
const officeYs = (n: number) => (n <= 1 ? [Y] : n === 2 ? [190, 410] : [110, 300, 490]);

const STATIONS = [
  { title: "Disclosure", zone: "Trusted person" },
  { title: "Names removed", zone: "This browser" },
  { title: "Crisis check", zone: "This browser" },
  { title: "AI labels needs", zone: "Server" },
  { title: "Code ranks routes", zone: "Server" },
  { title: "Student's phone", zone: "Private link" },
  { title: "Student decides", zone: "Consent" },
];

const SHIELD_COLOR: Record<Shield, string> = {
  confidential: "#a78bfa",
  limited_sharing: "#60a5fa",
  academic_record: "#fbbf24",
};
const SHIELD_LABEL: Record<Shield, string> = {
  confidential: "Confidential",
  limited_sharing: "Limited sharing",
  academic_record: "Academic record",
};

const ms = (v: number) => (v < 1 ? "<1 ms" : `${Math.round(v)} ms`);
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export default function RelayPage() {
  const [route, setRoute] = useState<RouteEv | null>(null);
  const [routed, setRouted] = useState<RoutedEv | null>(null);
  const [sent, setSent] = useState<{ id: string; sentAfter: number } | null>(null);

  useEffect(
    () =>
      relayListen((e) => {
        if (e.type === "reset") {
          setRoute(null);
          setRouted(null);
          setSent(null);
        } else if (e.type === "route") {
          setRoute(e);
          setRouted(null);
          setSent(null);
        } else if (e.type === "routed") setRouted(e);
        else if (e.type === "sent") setSent({ id: e.id, sentAfter: e.sentAfter });
      }),
    [],
  );

  // A referral in progress on this laptop has nothing on the server yet. Otherwise follow
  // the one it sent, or, opened on another screen, the latest one.
  const pollUrl = route && !sent ? null : `/api/relay${sent ? `?id=${sent.id}` : ""}`;
  const { data } = usePoll<{ referral: RelayReferral | null }>(pollUrl, 1000);
  const server = pollUrl ? (data?.referral ?? null) : null;

  const status = server?.status ?? (sent ? "sent" : null);
  const live = !!route; // pre-send steps seen live, with real timings
  const crisis = !!(route?.crisis || routed?.crisis);

  // How far the baton has travelled, and which station is working right now.
  let done = -1;
  let active = -1;
  if (route) {
    done = 2;
    active = 3;
  }
  if (routed || (!route && server)) {
    done = 4;
    active = 5;
  }
  if (status === "sent") active = 5;
  if (status === "opened") {
    done = 5;
    active = 6;
  }
  if (status === "connected" || status === "declined") {
    done = 6;
    active = -1;
  }
  if (!route && !server) active = 0;

  const batonAt = active >= 0 ? Math.min(active, 6) : 6;
  const stops = routed?.stops ?? server?.stops ?? 3;
  const offices = status === "connected" ? (server?.offices ?? []) : [];
  const branches = offices.length ? offices.length : Math.max(1, stops);
  const ys = officeYs(branches);

  const startAt = route?.at ?? (server ? Date.parse(server.createdAt) : null);
  const sentAfter = sent?.sentAfter ?? 0;
  const frozen =
    status === "connected" && server?.connectedAt
      ? sentAfter + (Date.parse(server.connectedAt) - Date.parse(server.createdAt)) / 1000
      : null;

  const caption = captionFor({ route, routed, status, crisis });

  const detail: (string | null)[] = [
    route ? (route.tagMode ? "Taps only" : "Message pasted") : server ? "Message" : null,
    route ? (route.tagMode ? "No text at all" : `${route.removed} removed · ${ms(route.scrubMs)}`) : server ? "Done" : null,
    route ? (route.crisis ? `Crisis card · ${ms(route.gateMs)}` : `Clear · ${ms(route.gateMs)}`) : server ? "Done" : null,
    routed
      ? routed.source === "tags"
        ? "From taps · no AI"
        : `${routed.needs} need${routed.needs === 1 ? "" : "s"} · ${sourceName(routed.source)}`
      : route
        ? "Labelling…"
        : server
          ? sourceName(server.source)
          : null,
    routed
      ? `${routed.stops} stop${routed.stops === 1 ? "" : "s"} · ${ms(routed.rankMs)}`
      : server
        ? `${server.stops} stop${server.stops === 1 ? "" : "s"}`
        : null,
    status === "opened" || status === "connected" || status === "declined"
      ? server?.openedAt
        ? `Opened +${clock(sentAfter + (Date.parse(server.openedAt) - Date.parse(server.createdAt)) / 1000)}`
        : "Opened"
      : status === "sent"
        ? "Buzzing…"
        : null,
    status === "connected" ? "Approved" : status === "declined" ? "Not now" : status === "opened" ? "Choosing…" : null,
  ];

  return (
    <div className="relay-bg flex min-h-screen flex-col text-[#e7efe9]">
      <header className="flex items-center justify-between gap-4 px-8 pt-6">
        <div className="flex items-center gap-3">
          <BatonMark size={28} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#5eead4]">The Relay</p>
            <p className="text-sm text-[#9fb3ab]">One disclosure, passed hand to hand. Each hand sees only its part.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {status === "connected" && (
            <span className="animate-pop rounded-full bg-[#34d399] px-4 py-1.5 text-sm font-bold text-[#04130e] shadow-[0_0_30px_#34d39988]">
              ✓ Connected
            </span>
          )}
          {startAt !== null && <Stopwatch start={startAt} frozen={frozen} />}
        </div>
      </header>

      <p
        key={caption}
        className="relay-fade mx-auto mt-6 max-w-5xl px-8 text-center text-[clamp(1.4rem,2.6vw,2.6rem)] font-semibold leading-tight tracking-tight"
        aria-live="polite"
      >
        {caption}
      </p>

      <div className="relative mx-auto mt-4 w-full max-w-[1500px] flex-1 px-6">
        <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
          <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <filter id="glow" filterUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
                <feGaussianBlur stdDeviation="6" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <linearGradient id="trail" x1="0" x2="1">
                <stop offset="0" stopColor="#5eead4" stopOpacity="0.2" />
                <stop offset="1" stopColor="#34d399" />
              </linearGradient>
            </defs>

            {/* Zones: where each part of the journey happens. */}
            <Zone x={XS[0] - 55} w={XS[2] - XS[0] + 110} label="Never leaves this browser" color="#5eead4" dashed />
            <Zone x={XS[3] - 60} w={XS[4] - XS[3] + 120} label="Server · labels only" color="#9fb3ab" />
            <Zone x={XS[5] - 60} w={XS[6] - XS[5] + 120} label="The student's own phone" color="#fcd34d" />

            {/* Track, then the lit part of it. */}
            <rect x={XS[0]} y={Y - 3} width={XS[6] - XS[0]} height={6} rx={3} fill="#1d2b27" />
            <rect
              x={XS[0]}
              y={Y - 3}
              height={6}
              rx={3}
              fill="url(#trail)"
              filter="url(#glow)"
              style={{ width: Math.max(0, (XS[Math.max(0, batonAt)] ?? XS[0]) - XS[0]), transition: "width 900ms cubic-bezier(.6,0,.2,1)" }}
            />

            {/* Branches to the offices: dashed and locked until the student approves. */}
            {ys.map((y, n) => {
              const d = `M${XS[6]},${Y} C${XS[6] + 90},${Y} ${OFFICE_X - 90},${y} ${OFFICE_X},${y}`;
              const lit = n < offices.length;
              return (
                <g key={`${branches}-${n}`}>
                  <path d={d} fill="none" stroke={status === "declined" ? "#3a2a2a" : "#1d2b27"} strokeWidth={5} strokeDasharray="2 10" strokeLinecap="round" />
                  {lit && (
                    <path
                      d={d}
                      fill="none"
                      stroke={SHIELD_COLOR[offices[n].shield]}
                      strokeWidth={5}
                      strokeLinecap="round"
                      pathLength={1}
                      filter="url(#glow)"
                      className="relay-draw"
                      style={{ animationDelay: `${n * 280}ms` }}
                    />
                  )}
                  <circle
                    cx={OFFICE_X}
                    cy={y}
                    r={12}
                    fill={lit ? SHIELD_COLOR[offices[n].shield] : "#0b1714"}
                    stroke={lit ? SHIELD_COLOR[offices[n].shield] : "#2a3a36"}
                    strokeWidth={3}
                    filter={lit ? "url(#glow)" : undefined}
                    className={lit ? "relay-light" : ""}
                    style={{ animationDelay: `${n * 280 + 500}ms` }}
                  />
                </g>
              );
            })}

            {/* Stations. */}
            {XS.map((x, n) => {
              const isDone = n <= done;
              const isActive = n === active;
              const red = crisis && n === 2;
              const color = red ? "#f87171" : "#34d399";
              return (
                <g key={n}>
                  {isActive && <circle cx={x} cy={Y} r={14} fill="none" stroke={color} strokeWidth={2} className="relay-pulse" />}
                  <circle
                    cx={x}
                    cy={Y}
                    r={isDone || isActive ? 13 : 10}
                    fill={isDone ? color : "#0b1714"}
                    stroke={isDone || isActive ? color : "#2a3a36"}
                    strokeWidth={3}
                    filter={isDone ? "url(#glow)" : undefined}
                    style={{ transition: "all 400ms ease" }}
                  />
                </g>
              );
            })}

            {/* The baton. */}
            <g
              style={{
                transform: `translate(${XS[batonAt]}px, ${Y}px)`,
                transition: "transform 900ms cubic-bezier(.6,0,.2,1)",
                opacity: status === "connected" || status === "declined" ? 0 : 1,
              }}
            >
              <rect x={-22} y={-7} width={44} height={14} rx={7} fill="#fef3c7" filter="url(#glow)" transform="rotate(-30)" />
            </g>
          </svg>

          {/* Station labels. */}
          {STATIONS.map((s, n) => (
            <div
              key={s.title}
              className="absolute w-[9.5%] -translate-x-1/2 text-center"
              style={{ left: pct(XS[n], W), top: pct(Y + 34, H) }}
            >
              <p className={`text-[clamp(0.7rem,1vw,1rem)] font-semibold leading-tight ${n <= done || n === active ? "" : "text-[#5b6f68]"}`}>
                {s.title}
              </p>
              <p className="mt-0.5 text-[clamp(0.55rem,0.7vw,0.72rem)] uppercase tracking-wider text-[#5b6f68]">
                {n === 0 ? (route?.role ?? server?.role ?? s.zone) : s.zone}
              </p>
              {detail[n] && (
                <div
                  className={`mt-1 font-mono text-[clamp(0.6rem,0.8vw,0.82rem)] leading-snug ${crisis && n === 2 ? "text-[#fca5a5]" : "text-[#5eead4]"}`}
                >
                  {detail[n]!.split(" · ").map((part) => (
                    <p key={part}>{part}</p>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Office cards. */}
          {ys.map((y, n) => {
            const o = offices[n];
            return (
              <div
                key={`${branches}-card-${n}`}
                className={`absolute -translate-y-1/2 rounded-2xl border px-4 py-3 ${o ? "relay-card border-white/10 bg-white/[0.06] backdrop-blur" : "border-dashed border-white/10 bg-transparent"}`}
                style={{ left: pct(OFFICE_X + 30, W), width: pct(W - OFFICE_X - 40, W), top: pct(y, H), animationDelay: `${n * 280 + 600}ms` }}
              >
                {o ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[clamp(0.8rem,1.1vw,1.1rem)] font-bold">{o.office}</p>
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#04130e]"
                        style={{ background: SHIELD_COLOR[o.shield] }}
                      >
                        {SHIELD_LABEL[o.shield]}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#9fb3ab]">
                      {o.service}
                      {o.checkedIn ? " · ✓ checked in" : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {o.fields.map((f) => (
                        <span key={f} className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px]">
                          {f}
                        </span>
                      ))}
                      <span className="rounded-md px-1.5 py-0.5 text-[11px] text-[#5b6f68] line-through">Health & family</span>
                      <span className="rounded-md px-1.5 py-0.5 text-[11px] text-[#5b6f68] line-through">Other offices</span>
                    </div>
                  </>
                ) : (
                  <p className="text-[clamp(0.75rem,1vw,1rem)] text-[#5b6f68]">
                    {status === "declined" ? "Nothing shared" : "🔒 Locked until the student approves"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 px-8 pb-5 text-xs text-[#5b6f68]">
        <span>
          {live ? "Live from this laptop" : server ? "Following the latest referral" : "Waiting"} · counts, timings and field
          names only. The message, the needs and the student's name never appear here. Demo data.
        </span>
        <span className="flex gap-2">
          <button
            className="rounded-lg border border-white/10 px-3 py-1.5 text-[#9fb3ab] hover:text-white"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          >
            Full screen
          </button>
          <Link href="/staff" target="_blank" className="rounded-lg border border-white/10 px-3 py-1.5 text-[#9fb3ab] hover:text-white">
            Open staff screen
          </Link>
        </span>
      </footer>
    </div>
  );
}

function captionFor({
  route,
  routed,
  status,
  crisis,
}: {
  route: RouteEv | null;
  routed: RoutedEv | null;
  status: RelayReferral["status"] | null;
  crisis: boolean;
}): string {
  if (status === "connected") return "Each office gets only what the student approved. Nobody retells anything.";
  if (status === "declined") return "The student said not now. Nothing was shared with anyone.";
  if (status === "opened") return "The student is choosing what each office may see.";
  if (status === "sent") return "The baton is with the student. No office knows anything yet.";
  if (crisis && route) return `Crisis card shown in ${ms(route.gateMs)}, before any AI. Talk to them now; the route waits.`;
  if (routed) return "The AI only labels needs. Code picks the offices, soonest deadline first.";
  if (route) {
    if (crisis) return `Crisis card shown in ${ms(route.gateMs)}. No network, no AI. Help comes first.`;
    if (route.tagMode) return "Three taps. Not one word of what they said leaves this laptop.";
    return `${route.removed} identifier${route.removed === 1 ? "" : "s"} removed before anything leaves this laptop.`;
  }
  return "Waiting for someone to pass the baton…";
}

function sourceName(source: string): string {
  return source === "ai" ? "AI" : source === "demo_cache" ? "demo cache" : source === "tags" ? "taps" : "keyword rules";
}

function clock(s: number): string {
  const w = Math.max(0, Math.floor(s));
  return `${Math.floor(w / 60)}:${String(w % 60).padStart(2, "0")}`;
}

function Stopwatch({ start, frozen }: { start: number; frozen: number | null }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (frozen !== null) return;
    const id = setInterval(() => setElapsed((Date.now() - start) / 1000), 250);
    return () => clearInterval(id);
  }, [start, frozen]);
  const s = frozen ?? elapsed;
  return (
    <div className={`rounded-xl px-4 py-2 text-right ${frozen !== null ? "bg-[#34d399] text-[#04130e]" : "bg-white/5"}`}>
      <p className="font-mono text-3xl font-bold tabular-nums leading-none">{clock(s)}</p>
      <p className={`mt-1 text-[10px] uppercase tracking-wider ${frozen !== null ? "text-[#04130e]/70" : "text-[#5b6f68]"}`}>
        message → booked slot
      </p>
    </div>
  );
}

function Zone({ x, w, label, color, dashed }: { x: number; w: number; label: string; color: string; dashed?: boolean }) {
  return (
    <g>
      <rect
        x={x}
        y={Y - 95}
        width={w}
        height={260}
        rx={22}
        fill={color}
        fillOpacity={0.035}
        stroke={color}
        strokeOpacity={0.35}
        strokeDasharray={dashed ? "8 8" : undefined}
      />
      <text x={x + 18} y={Y - 68} fill={color} fillOpacity={0.8} fontSize={15} fontWeight={700} letterSpacing={2}>
        {label.toUpperCase()}
      </text>
    </g>
  );
}
