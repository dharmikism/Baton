"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BatonMark } from "@/components/ui";
import { usePoll } from "@/lib/use-poll";

interface InboxMessage {
  id: string;
  createdAt: string;
  from: string;
  text: string;
  link: string;
}

/**
 * Demo phone. Stands in for the SMS or email that carries the consent link.
 * Buzzes with navigator.vibrate (Android) and a short chime (everywhere else).
 */
export default function InboxDemoPage() {
  const { data } = usePoll<{ messages: InboxMessage[] }>("/api/inbox", 1000);
  const messages = data?.messages ?? [];
  const [armed, setArmed] = useState(false);
  const [banner, setBanner] = useState<InboxMessage | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);

  function arm() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    } catch {
      /* no audio available */
    }
    navigator.vibrate?.(30);
    setArmed(true);
  }

  useEffect(() => {
    if (!data) return;
    if (seen.current === null) {
      seen.current = new Set(data.messages.map((m) => m.id));
      return;
    }
    const fresh = data.messages.filter((m) => !seen.current!.has(m.id));
    if (fresh.length === 0) return;
    fresh.forEach((m) => seen.current!.add(m.id));
    setBanner(fresh[0]);
    navigator.vibrate?.([220, 120, 220]);
    chime(audio.current);
  }, [data]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 8000);
    return () => clearTimeout(t);
  }, [banner]);

  // The lock-screen clock is client-only, so it's set in an effect rather than during render.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#16302c] to-[#0d1b19] text-white">
      {banner && (
        <Link
          href={banner.link}
          className="animate-banner absolute inset-x-3 top-3 z-10 block rounded-2xl bg-white/95 p-3 text-ink shadow-2xl"
        >
          <div className="flex items-center gap-2 text-xs text-muted">
            <BatonMark size={16} /> BATON · now
          </div>
          <p className="mt-1 font-semibold">Your {banner.from.toLowerCase()} sent you a private link</p>
          <p className="line-clamp-2 text-sm text-muted">{banner.text}</p>
        </Link>
      )}

      <div className="px-6 pt-20 text-center">
        <p className="h-16 text-6xl font-light tabular-nums">
          {now?.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: false })}
        </p>
        <p className="mt-1 h-6 text-white/70">
          {now?.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        </p>
      </div>

      <div className="mx-auto mt-10 max-w-md space-y-3 px-4 pb-10">
        {!armed && (
          <button onClick={arm} className="w-full rounded-2xl bg-white/10 p-4 text-left ring-1 ring-white/20 hover:bg-white/15">
            <p className="font-semibold">Tap to turn on the buzz</p>
            <p className="text-sm text-white/70">Phones only vibrate or chime after a tap on the page.</p>
          </button>
        )}
        {messages.length === 0 && <p className="text-center text-sm text-white/60">No messages yet</p>}
        {messages.map((m) => (
          <Link key={m.id} href={m.link} className="block rounded-2xl bg-white/10 p-4 backdrop-blur hover:bg-white/15">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>From your {m.from.toLowerCase()}</span>
              <span>{new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
            </div>
            <p className="mt-1 text-sm leading-relaxed">{m.text}</p>
            <p className="mt-2 text-sm font-semibold text-emerald-300">Open your route →</p>
          </Link>
        ))}
        <p className="pt-4 text-center text-[11px] uppercase tracking-wide text-white/40">
          Demo inbox · in production the link arrives by SMS or email
        </p>
      </div>
    </div>
  );
}

function chime(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    for (const [i, f] of [880, 1320].entries()) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.15);
      g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.15 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.15 + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.15);
      o.stop(t + i * 0.15 + 0.32);
    }
  } catch {
    /* ignore */
  }
}
