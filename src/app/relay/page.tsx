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

const GROUPS = [
  { title: "In the browser", from: 0, to: 3 },
  { title: "Routing service", from: 3, to: 5 },
  { title: "Student’s phone", from: 5, to: 7 },
];

const STATIONS = [
  { title: "Disclosure", zone: "Trusted person" },
  { title: "Names removed", zone: "This browser" },
  { title: "Crisis check", zone: "This browser" },
  { title: "Identify needs", zone: "Server" },
  { title: "Rank routes", zone: "Server" },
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
  const { data, error } = usePoll<{ referral: RelayReferral | null }>(pollUrl, 1000);
  const referral = data?.referral;
  const server = pollUrl && referral && (!sent || sent.id === referral.id) ? referral : null;

  const status = server?.status ?? (sent ? "sent" : null);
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
  if (crisis && !routed && !status) {
    done = 1;
    active = 2;
  }

  const offices = status === "connected" ? (server?.offices ?? []) : [];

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
        : routed.source === "memory"
          ? `Verified memory · AI skipped · ${ms(routed.aiMs)}`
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

  const stage = status === "connected" ? "Handoff complete" : status === "declined" ? "Sharing declined"
    : status === "opened" ? "Reviewing permissions" : status === "sent" ? "Link delivered"
    : crisis ? "Crisis check" : routed ? "Route ready" : route ? "Finding support" : "On standby";
  const position = Math.max(0, active >= 0 ? active : done);

  return (
    <main className="relay-board">
      <header className="relay-nav">
        <div className="relay-brand"><Link href="/" aria-label="Baton home"><BatonMark size={34} />Baton</Link><span>Relay demo</span></div>
        <div className="relay-actions">
          <button onClick={() => document.fullscreenElement ? void document.exitFullscreen().catch(() => {}) : void document.documentElement.requestFullscreen?.().catch(() => {})}>Full screen</button>
          <Link href="/staff" target="_blank">Open staff screen <span aria-hidden>↗</span></Link>
        </div>
      </header>

      <div className="relay-shell">
        <section className="relay-hero">
          <div className="relay-hero-art" aria-hidden="true"><div className="lanes">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ inset: i * 13 }} />)}</div></div>
          <div className="relative">
            <span className="relay-kicker">Live referral demo</span>
            <h1>The Relay<span>.</span></h1>
            <p aria-live="polite">{caption}</p>
          </div>
          <div className="relay-readout"><span className="relay-kicker">Current state</span><strong>{stage}</strong>
            {startAt !== null && <Stopwatch start={startAt} frozen={frozen} />}
          </div>
        </section>

        <section className="relay-section" aria-labelledby="journey">
          <div className="relay-section-head"><h2 id="journey">Handoff track</h2><span>{Math.max(0, done + 1)} / {STATIONS.length} steps complete</span></div>
          <div className="relay-rail" aria-hidden="true"><div style={{width: `${position / 6 * 100}%`}} /><i style={{left: `${position / 6 * 100}%`}} /></div>
          <div className="relay-groups">
            {GROUPS.map(group => (
              <section key={group.title} className="relay-group">
                <h3>{group.title}</h3>
                <ol start={group.from + 1}>
                  {STATIONS.slice(group.from, group.to).map((station, offset) => {
                    const i = group.from + offset;
                    const state = active === i ? "active" : i <= done ? "done" : "waiting";
                    return <li key={station.title} data-state={state} aria-current={state === "active" ? "step" : undefined}>
                      <span className="relay-node" aria-hidden>{state === "done" ? "✓" : i + 1}</span>
                      <div><strong>{station.title}</strong><span className="sr-only">, {state}</span>
                        <p>{detail[i] ?? (i === 0 ? route?.role ?? server?.role ?? station.zone : station.zone)}</p>
                      </div>
                    </li>;
                  })}
                </ol>
              </section>
            ))}
          </div>
        </section>
        <section className="relay-section" aria-labelledby="offices">
          <div className="relay-section-head"><h2 id="offices">Office briefs</h2><span>{offices.length} shared</span></div>
          {offices.length ? <div className="brief-grid">{offices.map(o => <article className="relay-brief" key={o.office + o.service}>
            <span className="brief-shield" style={{ color: SHIELD_COLOR[o.shield] }}>{SHIELD_LABEL[o.shield]}</span>
            <h3>{o.office}</h3><p>{o.service}{o.checkedIn ? " · Checked in" : ""}</p>
            <ul aria-label="Approved fields">{o.fields.map(field => <li key={field}>{field}</li>)}</ul>
          </article>)}</div> : <div className="brief-empty">
            <span className="lock-icon" aria-hidden><i /></span>
            <div><strong>{status === "declined" ? "Nothing shared" : status === "connected" ? "No office briefs" : "Offices are locked"}</strong>
              <p>{status === "declined" ? "The student declined this handoff." : status === "connected" ? "There are no approved briefs to display." : "Each office receives its brief only after the student approves it."}</p></div>
          </div>}
        </section>
        <footer className="relay-foot"><span>{pollUrl && error ? "Reconnecting to server…" : route ? "Live from this laptop" : server ? "Following the latest referral" : "Listening for a referral"}</span><span>Demo data · Only counts, timings and field labels appear here alongside office information.</span></footer>
      </div>
    </main>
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
  return source === "ai" ? "AI" : source === "memory" ? "verified memory" : source === "demo_cache" ? "demo cache" : source === "tags" ? "taps" : "keyword rules";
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
  return <p className="relay-clock"><b>{clock(s)}</b> elapsed</p>;
}
