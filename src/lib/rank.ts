import type { NeedCategory } from "./categories";
import { SERVICES, daysLeft, getService, type Service } from "./catalog";
import type { RouteStop, TriageOutput } from "./schemas";

export const MAX_ROUTES = 3;

/**
 * Pick the best service for one need. Prefers services where the need is the
 * primary category, then services whose name echoes the evidence ("exam" -> Exam deferral),
 * then catalog order.
 */
function candidatesFor(category: NeedCategory, evidence: string, preferred?: string): Service[] {
  const ev = evidence.toLowerCase();
  // Only the service's leading word ("Exam", "Scholarship", "Fee"), so generic
  // words like "renewal" or "desk" can't steer the choice.
  const echo = (s: Service) => {
    const lead = s.name.toLowerCase().split(/[^a-z]+/)[0];
    return lead.length > 2 && new RegExp(`\\b${lead}`).test(ev) ? 0 : 1;
  };
  return SERVICES.map((s, order) => ({ s, order }))
    .filter(({ s }) => s.categories.includes(category))
    .sort(
      (a, b) =>
        // Routing memory: an office staff confirmed for this need goes first.
        Number(b.s.id === preferred) - Number(a.s.id === preferred) ||
        a.s.categories.indexOf(category) - b.s.categories.indexOf(category) ||
        echo(a.s) - echo(b.s) ||
        a.order - b.order,
    )
    .map(({ s }) => s);
}

const WELLBEING: NeedCategory[] = ["mental_wellbeing"];

/** Relay: a stop with no slot inside this window hands over to its backup service. */
export const RELAY_HOURS = 48;

interface Relayed {
  service: Service;
  /** The deadline the student is racing. Stays the original's if the backup has none. */
  deadlineId: string | null;
  reroutedFrom: string | null;
  rerouteReason: string | null;
}

function relay(service: Service): Relayed {
  const keep = { service, deadlineId: service.deadline_id, reroutedFrom: null, rerouteReason: null };
  if (service.typical_wait_hours <= RELAY_HOURS || !service.backup_service_id) return keep;
  const backup = getService(service.backup_service_id);
  if (backup.typical_wait_hours > RELAY_HOURS) return keep;
  const days = Math.round(service.typical_wait_hours / 24);
  return {
    service: backup,
    deadlineId: backup.deadline_id ?? service.deadline_id,
    reroutedFrom: service.id,
    rerouteReason: `${service.name} has no slot within ${RELAY_HOURS} hours (next one in about ${days} days)`,
  };
}

/**
 * Cost-of-delay ranking, all in code:
 * 1. Map each need to one service, at most one stop per office.
 * 2. days_left = deadline minus today (no deadline counts as 30).
 * 3. Sort by days_left, then confidence. Cap at 3.
 * 4. An urgent tone moves wellbeing stops to the top.
 * 5. A safety concern always adds a confidential wellbeing stop.
 * 6. Relay: a service with no slot within 48 h is swapped for its backup.
 * `prefer` (routing memory) only reorders offices that already serve the need.
 */
export type Preferred = Partial<Record<string, string>>;

export function rankRoutes(triage: TriageOutput, now = new Date(), prefer: Preferred = {}): RouteStop[] {
  const stops: (Relayed & { categories: NeedCategory[]; confidence: number })[] = [];
  const needs = [...triage.needs].sort((a, b) => b.confidence - a.confidence);
  // A safety concern always comes with a confidential option, not only offices that must act on reports.
  const safety = needs.find((n) => n.category === "safety_concern");
  if (safety && !needs.some((n) => WELLBEING.includes(n.category))) {
    needs.push({ category: "mental_wellbeing", confidence: safety.confidence, evidence: safety.evidence });
  }

  for (const need of needs) {
    const candidates = candidatesFor(need.category, need.evidence, prefer[need.category]);
    if (candidates.length === 0) continue;
    const sameOffice = (s: Service) => stops.find((st) => st.service.office === s.office);

    const pick = candidates.find((s) => !sameOffice(s));
    if (pick) {
      stops.push({ ...relay(pick), categories: [need.category], confidence: need.confidence });
    } else {
      // Every candidate office already has a stop: fold this need into it.
      const existing = sameOffice(candidates[0])!;
      if (!existing.categories.includes(need.category)) existing.categories.push(need.category);
      existing.confidence = Math.max(existing.confidence, need.confidence);
    }
  }

  const urgent = triage.tone === "urgent";
  const isWellbeing = (cats: NeedCategory[]) => cats.every((c) => WELLBEING.includes(c));

  return stops
    .map((st) => ({
      serviceId: st.service.id,
      needCategories: st.categories,
      confidence: st.confidence,
      daysLeft: daysLeft(st.deadlineId, now),
      optional: !urgent && isWellbeing(st.categories),
      deadlineId: st.deadlineId,
      reroutedFrom: st.reroutedFrom,
      rerouteReason: st.rerouteReason,
    }))
    .sort((a, b) => {
      if (urgent) {
        const wa = isWellbeing(a.needCategories) ? 0 : 1;
        const wb = isWellbeing(b.needCategories) ? 0 : 1;
        if (wa !== wb) return wa - wb;
      }
      return a.daysLeft - b.daysLeft || b.confidence - a.confidence;
    })
    .slice(0, MAX_ROUTES)
    .map((st, i) => ({ ...st, rank: i + 1 }));
}

export function routeService(stop: RouteStop): Service {
  return getService(stop.serviceId);
}
