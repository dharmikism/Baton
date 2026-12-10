import { rankRoutes } from "@/lib/rank";
import { CreateReferralRequest, type ReferralDoc } from "@/lib/schemas";
import { getStore } from "@/lib/server/store";
import { newId, newToken } from "@/lib/server/views";

const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Staff taps Send: create the referral and its signed, expiring consent link. */
export async function POST(request: Request) {
  const body = CreateReferralRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { scrubbedText, role, triage, source, replyText } = body.data;

  const now = new Date();
  const { token, hash } = newToken();
  const doc: ReferralDoc = {
    id: newId("ref"),
    tokenHash: hash,
    demoInboxToken: token,
    referrerRole: role,
    scrubbedText,
    tone: triage.tone,
    needs: triage.needs,
    summaryForStudent: triage.summary_for_student,
    replyText,
    source,
    // Recomputed here so routing is always decided by server code.
    routes: rankRoutes(triage, now),
    status: "sent",
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
    openedAt: null,
    connectedAt: null,
    briefs: [],
  };
  await getStore().create(doc);

  return Response.json({ id: doc.id, link: `/r/${token}` });
}
