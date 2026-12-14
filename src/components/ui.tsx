import Link from "next/link";
import type { ReactNode } from "react";
import { SHIELD_INFO, type Shield } from "@/lib/catalog";
import { STRINGS, type Lang } from "@/lib/i18n";

const SHIELD_STYLE: Record<Shield, string> = {
  confidential: "bg-conf-soft text-conf border-conf/30",
  limited_sharing: "bg-limited-soft text-limited border-limited/30",
  academic_record: "bg-record-soft text-record border-record/30",
};

/** The same tint as a background, for card headers. */
export const SHIELD_TINT: Record<Shield, string> = {
  confidential: "bg-conf-soft",
  limited_sharing: "bg-limited-soft",
  academic_record: "bg-record-soft",
};

const SHIELD_ICON: Record<Shield, string> = {
  confidential: "🔒",
  limited_sharing: "◐",
  academic_record: "📄",
};

export function ShieldBadge({
  shield,
  withDetail = false,
  solid = false,
  lang = "en",
}: {
  shield: Shield;
  withDetail?: boolean;
  /** White fill, for use on a tinted header. */
  solid?: boolean;
  lang?: Lang;
}) {
  const info = { ...SHIELD_INFO[shield], label: STRINGS[lang].shield[shield] };
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span
        className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${SHIELD_STYLE[shield]} ${solid ? "bg-card!" : ""}`}
      >
        <span aria-hidden>{SHIELD_ICON[shield]}</span>
        {info.label}
      </span>
      {withDetail && <span className="text-xs text-muted">{info.detail}</span>}
    </span>
  );
}

export function DaysPill({ days, lang = "en" }: { days: number | null; lang?: Lang }) {
  const label = STRINGS[lang].daysPill(days);
  if (days === null) {
    return <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-muted">{label}</span>;
  }
  const tone =
    days <= 3 ? "bg-danger-soft text-danger" : days <= 7 ? "bg-warn-soft text-warn" : "bg-paper text-muted";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>;
}

export function DemoLabel({ className = "", lang = "en" }: { className?: string; lang?: Lang }) {
  return (
    <span className={`text-[11px] font-medium uppercase tracking-wide text-muted ${className}`}>
      {STRINGS[lang].demoData}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-card p-5 shadow-[0_3px_14px_rgba(23,35,36,0.04)] ${className}`}>{children}</div>;
}

export function TopBar({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-5 py-4">
      <div className="flex items-center gap-2">
        <Link href="/" className="campus-brand">
          <BatonMark size={30} />
          Baton
        </Link>
        <span className="text-muted">/</span>
        <span className="text-muted">{title}</span>
      </div>
      {right}
    </header>
  );
}

export function BatonMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {/* A relay baton mid-handoff: the tube, and the amber band where the next hand takes it. */}
      <g transform="rotate(-35 12 12)">
        <rect x="2" y="9" width="20" height="6" rx="3" fill="var(--color-baton)" />
        <rect x="15" y="9" width="3" height="6" fill="var(--color-handoff)" />
      </g>
    </svg>
  );
}

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 font-semibold text-white transition hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-card px-4 py-2 font-semibold text-ink transition hover:bg-ink hover:text-white disabled:opacity-50",
  ghost: "inline-flex items-center justify-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:bg-paper hover:text-ink",
};

/** Relay: shown on a stop that replaced a service with no slot in time. */
export function RerouteNote({ text }: { text: string }) {
  return (
    <p className="mt-2 flex gap-1.5 rounded-lg bg-limited-soft px-2.5 py-1.5 text-xs text-limited">
      <span aria-hidden>↪</span>
      <span>{text}</span>
    </p>
  );
}
