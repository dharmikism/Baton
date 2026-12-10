import { z } from "zod";
import { NeedCategory, REFERRER_ROLES } from "./categories";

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

export const TriageSource = z.enum(["ai", "demo_cache", "rules_fallback"]);
export type TriageSource = z.infer<typeof TriageSource>;

export const ReferrerRole = z.enum(REFERRER_ROLES);

export const TriageRequest = z.object({
  scrubbedText: z.string().min(1).max(4000),
  role: ReferrerRole,
});

export const RouteStop = z.object({
  rank: z.number(),
  serviceId: z.string(),
  needCategories: z.array(NeedCategory),
  confidence: z.number(),
  daysLeft: z.number(),
  optional: z.boolean(),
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
});
export type Brief = z.infer<typeof Brief>;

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
});
export type ReferralDoc = z.infer<typeof ReferralDoc>;

export const CreateReferralRequest = z.object({
  scrubbedText: z.string().min(1).max(4000),
  role: ReferrerRole,
  triage: TriageOutput,
  source: TriageSource,
  replyText: z.string().min(1).max(2000),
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
});
