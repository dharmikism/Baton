import type { TriageSource } from "@/lib/schemas";

/**
 * The trust story, live: every step a referral passes through, where it runs,
 * and how long it really took. Steps 1–2 never leave the browser.
 */
export type StepState = "idle" | "active" | "done" | "alert" | "muted";

export interface PipelineData {
  phase: "idle" | "routing" | "routed" | "sending" | "sent";
  tagMode: boolean;
  removed: number | null;
  scrubMs: number | null;
  gateMs: number | null;
  crisis: boolean;
  source: TriageSource | null;
  aiMs: number | null;
  rankMs: number | null;
  stops: number | null;
  status: "sent" | "opened" | "connected" | "declined" | null;
}

const SOURCE_NAME: Record<TriageSource, string> = {
  ai: "Claude",
  demo_cache: "Demo cache",
  rules_fallback: "Keyword rules",
  tags: "Skipped",
  memory: "Verified memory · AI skipped",
};

function ms(n: number | null): string {
  if (n === null) return "";
  if (n < 0.01) return "<1 ms";
  if (n < 1) return `${n.toFixed(2)} ms`;
  if (n < 1000) return `${Math.round(n)} ms`;
  return `${(n / 1000).toFixed(1)} s`;
}

interface Step {
  title: string;
  where: string;
  state: StepState;
  detail: string;
}

function steps(d: PipelineData): Step[] {
  const started = d.phase !== "idle";
  const routed = d.phase === "routed" || d.phase === "sending" || d.phase === "sent";
  const sent = d.phase === "sent";
  const st = d.status;
  return [
    {
      title: d.tagMode ? "Tags only" : "Scrub",
      where: "This browser",
      state: started ? "done" : "idle",
      detail: !started ? "Names, IDs, contacts" : d.tagMode ? "No text at all" : `${d.removed} removed · ${ms(d.scrubMs)}`,
    },
    {
      title: "Crisis gate",
      where: "This browser",
      state: !started ? "idle" : d.crisis ? "alert" : "done",
      detail: !started ? "Before any AI" : `${d.crisis ? "Crisis card shown" : "Clear"} · ${ms(d.gateMs)}`,
    },
    {
      title: "AI labels needs",
      where: "Server",
      state: d.phase === "routing" ? "active" : routed ? (d.source === "tags" ? "muted" : "done") : "idle",
      detail:
        d.phase === "routing"
          ? "Labelling…"
          : routed && d.source
            ? `${SOURCE_NAME[d.source]}${d.source === "tags" ? " (tag mode)" : ` · ${ms(d.aiMs)}`}`
            : "12 labels, nothing else",
    },
    {
      title: "Code ranks routes",
      where: "Server",
      state: routed ? "done" : "idle",
      detail: routed ? `${d.stops} stop${d.stops === 1 ? "" : "s"} · ${ms(d.rankMs)}` : "By deadline",
    },
    {
      title: "Student decides",
      where: "Student's phone",
      state: !sent ? "idle" : st === "connected" ? "done" : st === "declined" ? "muted" : "active",
      detail: !sent
        ? "Consent, per office"
        : st === "connected"
          ? "Approved"
          : st === "declined"
            ? "Said no: nothing shared"
            : st === "opened"
              ? "Choosing what to share…"
              : "Link sent",
    },
    {
      title: "Offices briefed",
      where: "Each office",
      state: st === "connected" ? "done" : "idle",
      detail: st === "connected" ? "Scoped briefs only" : "Only what's approved",
    },
  ];
}

const DOT: Record<StepState, string> = {
  idle: "border-line bg-card text-muted",
  active: "border-accent bg-card text-accent animate-pulse",
  done: "border-accent bg-accent text-white",
  alert: "border-danger bg-danger text-white",
  muted: "border-line bg-paper text-muted",
};

export function Pipeline({ data }: { data: PipelineData }) {
  const list = steps(data);
  return (
    <div className="border-b border-line bg-card/70">
      <div className="mx-auto max-w-6xl px-5 py-3">
        <ol className="relative grid grid-cols-3 gap-y-3 md:grid-cols-6" aria-label="Referral pipeline">
          {/* Trust boundary: the first two steps never leave this browser. */}
          <li
            aria-hidden
            className="pointer-events-none absolute -top-1 bottom-0 left-0 hidden w-1/3 rounded-xl border border-dashed border-accent/40 bg-accent-soft/30 md:block"
          />
          {list.map((s, i) => (
            <li key={s.title} className="relative flex flex-col items-center px-1 text-center">
              {i > 0 && (
                <span aria-hidden className="absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 bg-line">
                  <span
                    className={`block h-full bg-accent transition-all duration-500 ${s.state === "idle" ? "w-0" : "w-full"}`}
                    style={{ transitionDelay: `${i * 120}ms` }}
                  />
                </span>
              )}
              <span
                className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors duration-300 ${DOT[s.state]}`}
                style={{ transitionDelay: `${i * 120}ms` }}
              >
                {s.state === "done" ? "✓" : s.state === "alert" ? "!" : i + 1}
              </span>
              <span className="mt-1 text-sm font-semibold leading-tight">{s.title}</span>
              <span className="text-[11px] uppercase tracking-wide text-muted">{s.where}</span>
              <span
                className={`mt-0.5 text-xs tabular-nums ${s.state === "alert" ? "font-semibold text-danger" : s.state === "idle" ? "text-muted" : "text-ink"}`}
              >
                {s.detail}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-1 hidden text-[11px] font-medium text-accent md:block">↑ Never leaves this browser</p>
      </div>
    </div>
  );
}
