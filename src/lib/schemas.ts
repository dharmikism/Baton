import { z } from "zod";
import { ALL_ROLES, NeedCategory } from "./categories";
import { TAG_IDS } from "./tags";

/** The AI contract. The model labels needs; code decides everything else. */
export const TriageOutput = z.object({
  needs: z
    .array(
      z.object({
        category: NeedCategory,
        confidence: z.number().min(0).max(1),
        evidence: z.string(),
      }),
    )
    .max(3),
  tone: z.enum(["routine", "concerned", "urgent"]),
  summary_for_student: z.string(),
  reply_draft: z.string(),
});
export type TriageOutput = z.infer<typeof TriageOutput>;

export const TriageSource = z.enum(["ai", "demo_cache", "rules_fallback", "tags", "memory"]);
export type TriageSource = z.infer<typeof TriageSource>;

export const ReferrerRole = z.enum(ALL_ROLES);

/** Either scrubbed free text, or (tag mode) up to three observation tags and no text at all. */
export const TriageRequest = z.union([
  z.object({
    scrubbedText: z.string().min(1).max(4000),
    role: ReferrerRole,
    /** The student said the earlier cases don't fit: route this without routing memory. */
    skipMemory: z.boolean().optional(),
  }),
  z.object({ tags: z.array(z.enum(TAG_IDS)).min(1).max(3), role: ReferrerRole }),
]);

export const RouteStop = z.object({
  rank: z.number(),
  serviceId: z.string(),
  needCategories: z.array(NeedCategory),
  confidence: z.number(),
  daysLeft: z.number(),
  optional: z.boolean(),
  /** The deadline this stop races. Kept from the original service when Relay reroutes. Absent on old docs: use the service's. */
  deadlineId: z.string().nullable().optional(),
  /** Relay: the service that had no slot in time, and why this stop replaced it. */
  reroutedFrom: z.string().nullable().optional(),
  rerouteReason: z.string().nullable().optional(),
});
export type RouteStop = z.infer<typeof RouteStop>;

export const ReferralStatus = z.enum(["sent", "opened", "connected", "declined"]);
export type ReferralStatus = z.infer<typeof ReferralStatus>;

export const Brief = z.object({
  id: z.string(),
  serviceId: z.string(),
  office: z.string(),
  /** Ordered label/value rows. Built from templates, never from AI text. */
  rows: z.array(z.object({ field: z.string(), label: z.string(), value: z.string() })),
  studentName: z.string(),
  slot: z.string(),
  approvedAt: z.string(),
  /** sha256 of the QR pass token. The token itself is derived from the student's link and never stored. */
  passHash: z.string().default(""),
  checkedInAt: z.string().nullable().default(null),
  /** The office's verdict after meeting the student. Feeds routing memory only if the student opted in. */
  verdict: z.enum(["right", "wrong"]).nullable().default(null),
  /** What the office says helped: an id from solutions.ts. */
  solutionId: z.string().nullable().default(null),
  /** The student's own answer after the visit. Never shown to the office or the referrer. */
  outcome: z.enum(["helped", "not_yet"]).nullable().default(null),
});
export type Brief = z.infer<typeof Brief>;

export const AuditEntry = z.object({
  at: z.string(),
  event: z.enum(["created", "opened", "approved", "declined", "pass_viewed", "checked_in", "verified", "followed_up"]),
  serviceId: z.string().nullable().default(null),
});
export type AuditEntry = z.infer<typeof AuditEntry>;

/** One referral, stored as a single document. Holds scrubbed text only, never the original paste. */
export const ReferralDoc = z.object({
  id: z.string(),
  tokenHash: z.string(),
  /** Demo only: lets the /inbox/demo phone open the link. In production the token goes out by SMS or email and is never stored. */
  demoInboxToken: z.string().nullable(),
  referrerRole: ReferrerRole,
  scrubbedText: z.string(),
  tone: TriageOutput.shape.tone,
  needs: TriageOutput.shape.needs,
  summaryForStudent: z.string(),
  replyText: z.string(),
  source: TriageSource,
  routes: z.array(RouteStop),
  status: ReferralStatus,
  createdAt: z.string(),
  expiresAt: z.string(),
  openedAt: z.string().nullable(),
  connectedAt: z.string().nullable(),
  briefs: z.array(Brief),
  /** Who saw what, when. Every brief view and check-in is logged. */
  audit: z.array(AuditEntry).default([]),
  /** Synthetic referral for the impact dashboard demo. Never shown on office or inbox screens. */
  simulated: z.boolean().default(false),
  /** Student opted in at approval: once an office confirms, the short need phrase may help route others. Off by default. */
  learn: z.boolean().default(false),
  /** Offices already tried on an earlier referral this one continues from. */
  triedServiceIds: z.array(z.string()).default([]),
});
export type ReferralDoc = z.infer<typeof ReferralDoc>;

export const CreateReferralRequest = z.object({
  scrubbedText: z.string().min(1).max(4000),
  role: ReferrerRole,
  triage: TriageOutput,
  source: TriageSource,
  replyText: z.string().min(1).max(2000),
  /** Routing memory: a staff-verified office per need. Only honoured if that office serves the need. */
  prefer: z.record(z.string(), z.string()).optional(),
});

export const StopChoice = z.object({
  serviceId: z.string(),
  include: z.boolean(),
  slot: z.string().optional(),
  studentNote: z.string().max(600).optional(),
  includeStaffText: z.boolean().optional(),
  datesAffected: z.string().max(200).optional(),
});
export type StopChoice = z.infer<typeof StopChoice>;

export const ApproveRequest = z.object({
  token: z.string().min(10),
  studentName: z.string().trim().min(1).max(80),
  choices: z.array(StopChoice).min(1),
  learn: z.boolean().optional(),
});
