import "server-only";
import { ALL_ROLES, NEED_CATEGORIES, type AnyRole, type NeedCategory } from "../categories";
import { deadlineDate, getDeadline, getService } from "../catalog";
import { rankRoutes } from "../rank";
import type { ReferralDoc, TriageOutput, TriageSource } from "../schemas";
import { newId, newToken } from "./views";

/**
 * Impact dashboard: aggregates only. No text, no names, no per-student rows.
 * Any count below K is suppressed, so a small group can't be singled out.
 */
export const K_ANON = 3;

/** A count, or null when it is 1..K-1 and must not be shown. */
function suppress(n: number): number | null {
  return n > 0 && n < K_ANON ? null : n;
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Did the student connect before the first stop's deadline closed? */
function beatDeadline(doc: ReferralDoc): boolean | null {
  const first = doc.routes[0];
  if (!first || !doc.connectedAt) return null;
  const deadlineId = first.deadlineId !== undefined ? first.deadlineId : getService(first.serviceId).deadline_id;
  const d = getDeadline(deadlineId ?? null);
  if (!d) return null;
  return Date.parse(doc.connectedAt) <= deadlineDate(d, new Date(doc.createdAt)).getTime();
}

export function computeImpact(docs: ReferralDoc[]) {
  const total = docs.length;
  const count = (s: ReferralDoc["status"]) => docs.filter((d) => d.status === s).length;
  const connected = docs.filter((d) => d.status === "connected" && d.connectedAt);
  const minutes = connected.map((d) => (Date.parse(d.connectedAt!) - Date.parse(d.createdAt)) / 60000);
  const raced = connected.map(beatDeadline).filter((b): b is boolean => b !== null);

  const needs = NEED_CATEGORIES.map((c) => ({
    category: c,
    count: suppress(docs.filter((d) => d.needs.some((n) => n.category === c)).length),
  })).filter((n) => n.count !== 0);

  // A second try after "not yet" isn't a new person being told.
  const firstTries = docs.filter((d) => !d.triedServiceIds?.length);
  const doors = ALL_ROLES.map((r) => ({
    role: r as AnyRole,
    count: suppress(firstTries.filter((d) => d.referrerRole === r).length),
  })).filter((r) => r.count !== 0);

  const outcomes = docs.flatMap((d) => d.briefs.map((b) => b.outcome)).filter((o) => o !== null && o !== undefined);
  const helped = outcomes.filter((o) => o === "helped").length;

  const bySource = (s: TriageSource) => docs.filter((d) => d.source === s).length;

  return {
    k: K_ANON,
    total,
    simulated: docs.filter((d) => d.simulated).length,
    status: {
      connected: suppress(count("connected")),
      opened: suppress(count("opened")),
      sent: suppress(count("sent")),
      declined: suppress(count("declined")),
    },
    loopClosure: total >= K_ANON ? connected.length / total : null,
    medianMinutesToConnect: connected.length >= K_ANON ? median(minutes) : null,
    deadlinesBeaten: raced.length >= K_ANON ? { beaten: raced.filter(Boolean).length, of: raced.length } : null,
    /**
     * Visits students said helped. Hidden below K answers, and also when either
     * side is 1..K-1, so nobody can work out who said "not yet".
     */
    helped:
      outcomes.length >= K_ANON && suppress(helped) !== null && suppress(outcomes.length - helped) !== null
        ? { yes: helped, of: outcomes.length }
        : null,
    retellsAfterFirst: 0,
    tagModeShare: total >= K_ANON ? bySource("tags") / total : null,
    needs,
    doors,
  };
}
export type Impact = ReturnType<typeof computeImpact>;

// ---------- Simulated term, for the stage demo ----------

/** Small seeded PRNG, so the simulated term looks the same at every rehearsal. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weighted<T>(rand: () => number, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [item, w] of items) {
    if ((r -= w) <= 0) return item;
  }
  return items[items.length - 1][0];
}

const ROLE_WEIGHTS: [AnyRole, number][] = [
  ["Professor", 30], ["Teaching assistant", 14], ["Hostel warden", 18], ["Club or sports mentor", 7],
  ["Peer mentor", 11], ["Staff member", 8], ["Friend", 16], ["Self-referral", 12],
];
const NEED_WEIGHTS: [NeedCategory, number][] = [
  ["financial_shortfall", 26], ["academic_deadline", 22], ["mental_wellbeing", 24], ["attendance_risk", 14],
  ["caregiving_or_family", 10], ["physical_health", 11], ["housing", 8], ["food_insecurity", 7],
  ["documents_or_visa", 4], ["disability_access", 4], ["safety_concern", 3],
];

/** About a term's worth of synthetic referrals over the last 4 weeks. Clearly flagged as simulated. */
export function simulateTerm(n = 140, now = new Date()): ReferralDoc[] {
  const rand = mulberry32(80);
  // Separate sequence, so adding follow-up answers leaves the rest of the term unchanged.
  const answers = mulberry32(81);
  const docs: ReferralDoc[] = [];
  for (let i = 0; i < n; i++) {
    const created = new Date(now.getTime() - (1 + rand() * 27) * 24 * 3600 * 1000);
    const k = weighted(rand, [[1, 35], [2, 45], [3, 20]] as [number, number][]);
    const cats = new Set<NeedCategory>();
    while (cats.size < k) cats.add(weighted(rand, NEED_WEIGHTS));
    const needs = [...cats].map((category, j) => ({ category, confidence: 0.85 - j * 0.1, evidence: "simulated" }));
    const tone: TriageOutput["tone"] = cats.has("safety_concern") ? "urgent" : k >= 2 ? "concerned" : "routine";
    const triage: TriageOutput = { needs, tone, summary_for_student: "", reply_draft: "" };
    const source = weighted<TriageSource>(rand, [["ai", 62], ["tags", 22], ["rules_fallback", 16]]);
    const r = rand();
    const status = r < 0.68 ? "connected" : r < 0.8 ? "opened" : r < 0.88 ? "declined" : "sent";
    // Time to connect: median around 40 minutes.
    // About 1 in 8 students sit on the link for days, so some deadlines are missed.
    const slow = rand() < 0.13;
    const mins = slow
      ? (2 + rand() * 7) * 24 * 60
      : Math.min(2 * 24 * 60, Math.max(3, Math.exp(Math.log(40) + (rand() + rand() + rand() - 1.5) * 1.6)));
    const at = (m: number) => new Date(created.getTime() + m * 60000).toISOString();
    const routes = rankRoutes(triage, created);
    const answered = answers() < 0.6;
    const outcome = answers() < 0.78 ? ("helped" as const) : ("not_yet" as const);
    docs.push({
      id: newId("sim"),
      tokenHash: newToken().hash,
      demoInboxToken: null,
      referrerRole: weighted(rand, ROLE_WEIGHTS),
      scrubbedText: "Simulated referral",
      tone,
      needs,
      summaryForStudent: "",
      replyText: "Simulated referral",
      source,
      routes,
      status,
      createdAt: created.toISOString(),
      expiresAt: new Date(created.getTime() + 7 * 24 * 3600 * 1000).toISOString(),
      openedAt: status === "sent" ? null : at(Math.min(mins, 20)),
      connectedAt: status === "connected" ? at(mins) : null,
      briefs:
        status === "connected" && answered && routes[0]
          ? [{
              id: newId("simb"), serviceId: routes[0].serviceId, office: getService(routes[0].serviceId).office, rows: [],
              studentName: "Simulated", slot: at(mins + 24 * 60), approvedAt: at(mins), passHash: "", checkedInAt: null,
              verdict: null, solutionId: null, outcome,
            }]
          : [],
      audit: [],
      simulated: true,
      learn: false,
      triedServiceIds: [],
    });
  }
  return docs;
}
