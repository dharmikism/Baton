import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { deadlineDate, getDeadline, getService, type Service } from "../catalog";
import { demoSlots, type DeadlineInfo } from "../briefs";
import type { ReferralDoc, RouteStop } from "../schemas";

export function newToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("base64url")}`;
}

export interface StopView extends RouteStop {
  service: Service;
  deadline: DeadlineInfo | null;
  slots: string[];
}

export function stopView(stop: RouteStop, now = new Date()): StopView {
  const service = getService(stop.serviceId);
  const d = getDeadline(service.deadline_id);
  return {
    ...stop,
    service,
    deadline: d
      ? { label: d.label, consequence: d.consequence, dateISO: deadlineDate(d, now).toISOString(), daysLeft: stop.daysLeft }
      : null,
    slots: demoSlots(service, now),
  };
}

/** What the student page needs. Never includes other referrals or the token hash. */
export function studentView(doc: ReferralDoc) {
  return {
    status: doc.status,
    referrerRole: doc.referrerRole,
    replyText: doc.replyText,
    summaryForStudent: doc.summaryForStudent,
    scrubbedText: doc.scrubbedText,
    tone: doc.tone,
    expiresAt: doc.expiresAt,
    stops: doc.routes.map((r) => stopView(r)),
    booked: doc.briefs.map((b) => ({ serviceId: b.serviceId, slot: b.slot })),
  };
}
export type StudentView = ReturnType<typeof studentView>;

/** What the referrer sees: status only. Never which office or what was shared. */
export function referrerView(doc: ReferralDoc) {
  return {
    id: doc.id,
    status: doc.status,
    createdAt: doc.createdAt,
    openedAt: doc.openedAt,
    connectedAt: doc.connectedAt,
  };
}
export type ReferrerView = ReturnType<typeof referrerView>;

export function isExpired(doc: ReferralDoc): boolean {
  return Date.parse(doc.expiresAt) < Date.now();
}
