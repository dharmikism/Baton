"use client";

import { useEffect, useRef, useState } from "react";
import { Card, DaysPill, ShieldBadge, btn } from "@/components/ui";
import { CATEGORY_LABELS, type NeedCategory } from "@/lib/categories";
import type { StopView } from "@/lib/server/views";

export interface EarlierCase {
  category: NeedCategory;
  serviceId: string;
  office: string;
  service: string;
  confirmations: number;
  solution: { id: string; label: string; count: number } | null;
  simulated: boolean;
  /** Where this student's route goes for it: the same service, or its Relay backup. */
  stop: StopView;
}

/**
 * What worked for earlier students with a similar problem, before this student
 * has told anyone. Shows the fix (from a closed list), the office and what to
 * bring. Never another student's words.
 */
export function EarlierCases({
  cases, others, busy, error, onBook, onNotMine, onEdit,
}: {
  cases: EarlierCase[];
  /** Stops on the route that no earlier case covers. */
  others: StopView[];
  busy: boolean;
  error: string | null;
  onBook: () => void;
  onNotMine: () => void;
  onEdit: () => void;
}) {
  const [kept, setKept] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="mt-5 space-y-3">
      <h2 ref={heading} tabIndex={-1} className="text-lg font-bold outline-none">
        Others have been in a similar spot. Here&apos;s what helped.
      </h2>

      {cases.map((c) => (
        <Card key={c.category}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>{CATEGORY_LABELS[c.category]}</span>
            <DaysPill days={c.stop.deadline?.daysLeft ?? null} />
          </div>
          <p className="mt-1.5 text-lg font-bold leading-snug">{c.solution?.label ?? c.service}</p>
          <p className="mt-1 text-sm text-muted">
            {c.solution
              ? `Helped in ${c.solution.count} earlier cases, confirmed by ${c.office}.`
              : `${c.office} was the right place in ${c.confirmations} earlier cases.`}
            {c.simulated && " (Simulated data)"}
          </p>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="grid grid-cols-[5.5rem_1fr] gap-2">
              <dt className="text-muted">Where</dt>
              <dd>
                {c.stop.service.office}: {c.stop.service.name}
                {c.stop.reroutedFrom === c.serviceId && (
                  <span className="block text-xs text-muted">{c.service} has no slot soon enough, so you&apos;d start here.</span>
                )}
              </dd>
            </div>
            {c.stop.service.what_to_bring.length > 0 && (
              <div className="grid grid-cols-[5.5rem_1fr] gap-2">
                <dt className="text-muted">Bring</dt>
                <dd>{c.stop.service.what_to_bring.join(", ")}</dd>
              </div>
            )}
          </dl>
          <div className="mt-3">
            <ShieldBadge shield={c.stop.service.shield} withDetail />
          </div>
        </Card>
      ))}

      {others.length > 0 && (
        <p className="text-sm text-muted">
          Your route also includes {others.map((r) => r.service.name).join(" and ")}.
        </p>
      )}

      {kept ? (
        <div role="status" className="rounded-xl bg-accent-soft p-3 text-sm">
          <p className="font-semibold">That&apos;s fine. No office has been told anything.</p>
          <p className="mt-0.5">Take a screenshot if you want to keep this. You can walk in on your own, or book here.</p>
        </div>
      ) : (
        <p className="text-sm text-muted">
          What works can differ for you. If you book, you pick a time and approve what each office sees first.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button className={btn.primary} onClick={onBook} disabled={busy}>
          {busy ? "One moment…" : "Book this"}
        </button>
        {!kept && (
          <button className={btn.secondary} onClick={() => setKept(true)} disabled={busy}>
            Just keep this info
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={btn.ghost} onClick={onNotMine} disabled={busy}>
          This isn&apos;t my situation
        </button>
        <button className={btn.ghost} onClick={onEdit} disabled={busy}>
          Change my message
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
