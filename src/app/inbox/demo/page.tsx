"use client";

import Image from "next/image";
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
    <div className="campus lock">
      <div aria-hidden className="lock-photo">
        <Image src="/campus.jpg" alt="" fill sizes="100vw" />
      </div>

      {banner && (
        <Link href={banner.link} className="lock-card animate-banner absolute! inset-x-3 top-3 z-10 mx-auto max-w-md">
          <div className="flex items-center gap-3">
            <span className="baton-catch">
              <BatonMark size={38} />
            </span>
            <div className="min-w-0">
              <p className="font-semibold leading-snug">Your {banner.from.toLowerCase()} sent you a private link</p>
              <p className="line-clamp-2 text-sm text-muted">{banner.text}</p>
            </div>
          </div>
        </Link>
      )}

      <div className={banner ? "buzz" : ""}>
        <div className="relative mx-auto max-w-md px-6 pt-28">
          <p className="lock-time">
            {now?.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: false })}
          </p>
          <p className="mt-2 h-7 text-lg text-[#d2edac]">
            {now?.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>

        <div className="relative mx-auto mt-8 max-w-md space-y-3 px-4 pb-24">
          {!armed && (
            <button onClick={arm} className="w-full rounded-[20px] bg-lime p-4 text-left text-ink transition-colors hover:bg-white">
              <p className="font-semibold">Tap to turn on the buzz</p>
              <p className="text-sm text-muted">Phones only vibrate or chime after a tap on the page.</p>
            </button>
          )}
          {messages.length === 0 && (
            <p className="rounded-[20px] border border-white/20 bg-track p-4 text-[#e0e8dd]">No messages yet. A private link will show up here.</p>
          )}
          {messages.map((m) => (
            <Link key={m.id} href={m.link} className="lock-card">
              <div className="flex items-center justify-between gap-2 text-sm text-muted">
                <span className="flex items-center gap-1.5">
                  <BatonMark size={20} /> From your {m.from.toLowerCase()}
                </span>
                <span>{new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
              </div>
              <p className="mt-2 leading-relaxed">{m.text}</p>
              <p className="mt-3 w-fit rounded-full bg-track px-4 py-2 text-sm font-semibold text-lime">Open your route →</p>
            </Link>
          ))}
        </div>
      </div>
      <p className="fixed inset-x-0 bottom-0 bg-track px-4 py-2.5 text-center text-xs text-[#e0e8dd]">
        Demo inbox. In production the link arrives by SMS or email.
      </p>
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
