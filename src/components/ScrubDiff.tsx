import type React from "react";
import { Card } from "@/components/ui";
import type { ScrubResult } from "@/lib/scrub";

/** The visible scrub: identifiers struck through, with the token that replaced each one. */
export function ScrubDiff({
  result,
  sent,
  audience = "staff",
}: {
  result: ScrubResult;
  sent: boolean;
  audience?: "staff" | "student";
}) {
  // Sweep order: the n-th identifier gets the n-th delay.
  const order = new Map<number, number>();
  result.segments.forEach((seg, i) => seg.kind && order.set(i, order.size));
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{sent ? "What left this browser" : "Before anything is sent"}</h2>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
          {result.removed} identifier{result.removed === 1 ? "" : "s"} removed
        </span>
      </div>
      <p className="leading-relaxed">
        {result.segments.map((s, i) =>
          s.kind ? (
            <span key={i}>
              {/* After Route, identifiers are struck one after another, so the room can watch them go. */}
              <span
                className={sent ? "scrub-sweep" : "scrubbed"}
                style={sent ? ({ "--d": `${order.get(i)! * 220}ms` } as React.CSSProperties) : undefined}
              >
                {s.text}
              </span>
              <span
                className={`ml-0.5 rounded bg-accent-soft px-1 font-mono text-xs text-accent ${sent ? "token-in inline-block" : ""}`}
                style={sent ? ({ "--d": `${order.get(i)! * 220 + 260}ms` } as React.CSSProperties) : undefined}
              >
                {s.token}
              </span>
            </span>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </p>
      <p className="text-xs text-muted">
        Health and family context is still sent, so the AI can understand the need. No office sees anything until{" "}
        {audience === "staff" ? "the student approves" : "you approve"}.
      </p>
    </Card>
  );
}
