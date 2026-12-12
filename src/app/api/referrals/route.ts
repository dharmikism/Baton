import { SELF_ROLE } from "@/lib/categories";
import { rankRoutes } from "@/lib/rank";
import { CreateReferralRequest, type ReferralDoc } from "@/lib/schemas";
import { getStore } from "@/lib/server/store";
import { audit, newId, newToken } from "@/lib/server/views";

const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Staff taps Send (or a student self-refers): create the referral and its
 * signed, expiring consent link.
 */
export async function POST(request: Request) {
  const body = CreateReferralRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { scrubbedText, role, triage, source, replyText, prefer } = body.data;

  const now = new Date();
  const { token, hash } = newToken();
  const doc: ReferralDoc = {
    id: newId("ref"),
    tokenHash: hash,
    // Self-referrals go straight to the student's own screen, not the demo phone.
    demoInboxToken: role === SELF_ROLE ? null : token,
    referrerRole: role,
    scrubbedText,
    tone: triage.tone,
    needs: triage.needs,
    summaryForStudent: triage.summary_for_student,
    replyText,
    source,
    // Recomputed here so routing is always decided by server code.
    routes: rankRoutes(triage, now, prefer),
    status: "sent",
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
    openedAt: null,
    connectedAt: null,
    briefs: [],
    audit: [],
    simulated: false,
    learn: false,
  };
  audit(doc, "created");
  await getStore().create(doc);

  return Response.json({ id: doc.id, link: `/r/${token}` });
}
