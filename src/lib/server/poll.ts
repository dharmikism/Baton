import "server-only";
import survey from "@/data/survey.json";

/**
 * "Ask the room": a live, anonymous version of survey question 1 that the
 * audience answers from their phones during the pitch. Counts only: no
 * names, no devices, no timestamps. Kept in memory, cleared with the demo.
 */
export const POLL_OPTIONS: string[] = survey.results.map((r) => r.label);

const g = globalThis as unknown as { __batonPoll?: Map<string, number> };
const counts = (g.__batonPoll ??= new Map(POLL_OPTIONS.map((o) => [o, 0])));

export function vote(choice: string): boolean {
  if (!counts.has(choice)) return false;
  counts.set(choice, (counts.get(choice) ?? 0) + 1);
  return true;
}

export function pollResults() {
  const results = POLL_OPTIONS.map((label) => ({ label, count: counts.get(label) ?? 0 }));
  return { total: results.reduce((n, r) => n + r.count, 0), results };
}

export function resetPoll() {
  for (const o of POLL_OPTIONS) counts.set(o, 0);
}
