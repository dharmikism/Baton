import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { deadlineDate, getDeadline, getService, type Service } from "../catalog";
import { demoSlots, type DeadlineInfo } from "../briefs";
import { nextOption } from "./followup";
import type { AuditEntry, ReferralDoc, RouteStop } from "../schemas";

export const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function newToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * QR pass for one booked stop: "<referralId>.<hmac>". Derived from the student's
 * link token, so only the student's page can show it; the server keeps only its hash.
 */
export function passToken(studentToken: string, referralId: string, briefId: string): string {
  return `${referralId}.${createHmac("sha256", studentToken).update(briefId).digest("base64url").slice(0, 32)}`;
}

export function audit(doc: ReferralDoc, event: AuditEntry["event"], serviceId: string | null = null) {
  doc.audit.push({ at: new Date().toISOString(), event, serviceId });
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("base64url")}`;
}

export interface StopView extends RouteStop {
  service: Service;
  /** Relay: the service this stop replaced, for the "rerouted from" line. */
  reroutedFromService: Service | null;
  deadline: DeadlineInfo | null;
  slots: string[];
}

export function stopView(stop: RouteStop, now = new Date()): StopView {
  const service = getService(stop.serviceId);
  const d = getDeadline(stop.deadlineId !== undefined ? stop.deadlineId : service.deadline_id);
  return {
    ...stop,
    service,
    reroutedFromService: stop.reroutedFrom ? getService(stop.reroutedFrom) : null,
    deadline: d
      ? { id: d.id, label: d.label, consequence: d.consequence, dateISO: deadlineDate(d, now).toISOString(), daysLeft: stop.daysLeft }
      : null,
    slots: demoSlots(service, now),
  };
}

/** What the student page needs. Never includes other referrals or the token hash. */
export function studentView(doc: ReferralDoc, token: string) {
  return {
    status: doc.status,
    referrerRole: doc.referrerRole,
    replyText: doc.replyText,
    summaryForStudent: doc.summaryForStudent,
    scrubbedText: doc.scrubbedText,
    tone: doc.tone,
    expiresAt: doc.expiresAt,
    // "Why this stop?": the words that led to it. The student's own message (scrubbed), or the referrer's taps.
    stops: doc.routes.map((r) => ({
      ...stopView(r),
      evidence: [...new Set(doc.needs.filter((n) => r.needCategories.includes(n.category)).map((n) => n.evidence))],
    })),
    booked: bookedView(doc, token),
  };
}
export type StudentView = ReturnType<typeof studentView>;

export function bookedView(doc: ReferralDoc, token: string) {
  return doc.briefs.map((b) => ({
    serviceId: b.serviceId,
    slot: b.slot,
    pass: passToken(token, doc.id, b.id),
    checkedInAt: b.checkedInAt,
    /** Ask "did this help?" only once the visit can have happened. */
    visited: !!b.checkedInAt || !!b.verdict || Date.parse(b.slot) < Date.now(),
    outcome: b.outcome ?? null,
    next: b.outcome === "not_yet" ? nextService(doc, b.serviceId) : null,
  }));
}
function nextService(doc: ReferralDoc, serviceId: string): Service | null {
  const next = nextOption(doc, serviceId);
  return next ? getService(next.serviceId) : null;
}
export type BookedStop = ReturnType<typeof bookedView>[number];

/** What an office sees for one brief: the approved rows, never the rest of the referral. */
export function officeBrief(doc: ReferralDoc, b: ReferralDoc["briefs"][number]) {
  return {
    id: b.id,
    referralId: doc.id,
    serviceId: b.serviceId,
    office: b.office,
    rows: b.rows,
    studentName: b.studentName,
    slot: b.slot,
    approvedAt: b.approvedAt,
    checkedInAt: b.checkedInAt,
    verdict: b.verdict ?? null,
    solutionId: b.solutionId ?? null,
  };
}
export type OfficeBrief = ReturnType<typeof officeBrief>;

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
