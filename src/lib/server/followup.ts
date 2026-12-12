import "server-only";
import type { NeedCategory } from "../categories";
import { SERVICES, getService } from "../catalog";
import type { ReferralDoc } from "../schemas";

/**
 * Where to go when a booked office didn't solve it: its named backup first,
 * then whichever other office covering the same need can see them soonest.
 * Never one the student already tried. Null when the catalog has nothing left.
 */
export function nextOption(doc: ReferralDoc, serviceId: string): { serviceId: string; categories: NeedCategory[] } | null {
  const stop = doc.routes.find((r) => r.serviceId === serviceId);
  if (!stop) return null;
  const tried = new Set([...doc.triedServiceIds, ...doc.briefs.map((b) => b.serviceId)]);
  const backup = getService(serviceId).backup_service_id;
  const next = SERVICES.filter((s) => !tried.has(s.id) && s.categories.some((c) => stop.needCategories.includes(c))).sort(
    (a, b) => Number(b.id === backup) - Number(a.id === backup) || a.typical_wait_hours - b.typical_wait_hours,
  )[0];
  return next ? { serviceId: next.id, categories: next.categories.filter((c) => stop.needCategories.includes(c)) } : null;
}
