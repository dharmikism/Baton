import { z } from "zod";
import { FRIEND_ROLE, SELF_ROLE } from "@/lib/categories";
import { daysLeft, getService } from "@/lib/catalog";
import type { ReferralDoc } from "@/lib/schemas";
import { nextOption } from "@/lib/server/followup";
import { getStore } from "@/lib/server/store";
import { LINK_TTL_MS, audit, hashToken, isExpired, newId, newToken } from "@/lib/server/views";

const NextRequest = z.object({ token: z.string().min(10), serviceId: z.string().min(1) });

/**
 * The first office didn't solve it: start a one-stop referral to the next
 * option, carrying the same scrubbed words so the student doesn't retell.
 * It opens on the normal consent page, so no office is told until they approve.
 */
export async function POST(request: Request) {
  const body = NextRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const store = getStore();
  const doc = await store.getByTokenHash(hashToken(body.data.token));
  if (!doc) return Response.json({ error: "This link isn't valid." }, { status: 404 });
  if (isExpired(doc)) return Response.json({ error: "This link has expired." }, { status: 410 });
  const brief = doc.briefs.find((b) => b.serviceId === body.data.serviceId);
  const stop = doc.routes.find((r) => r.serviceId === body.data.serviceId);
  if (!brief || !stop || brief.outcome !== "not_yet") {
    return Response.json({ error: "Tell us how it went first." }, { status: 409 });
  }
  const next = nextOption(doc, stop.serviceId);
  if (!next) return Response.json({ error: "No other office covers this." }, { status: 404 });

  const now = new Date();
  const service = getService(next.serviceId);
  const { token, hash } = newToken();
  const created: ReferralDoc = {
    ...doc,
    id: newId("ref"),
    tokenHash: hash,
    demoInboxToken: null,
    // The student is asking for themselves now, so the first referrer isn't told.
    referrerRole: SELF_ROLE,
    // A friend's words or a staff member's taps aren't the student's message, so don't offer them as one.
    scrubbedText:
      doc.referrerRole === FRIEND_ROLE || doc.source === "tags"
        ? "I tried another office first and it isn't sorted yet."
        : doc.scrubbedText,
    summaryForStudent: "This office covers the same need, and you haven't tried it yet.",
    needs: doc.needs.filter((n) => next.categories.includes(n.category)),
    routes: [
      {
        rank: 1,
        serviceId: service.id,
        needCategories: next.categories,
        confidence: stop.confidence,
        daysLeft: daysLeft(service.deadline_id, now),
        optional: false,
        deadlineId: service.deadline_id,
      },
    ],
    replyText: "Sorry the first place didn't sort it. Here's the next one that can help, and you still choose what they see.",
    status: "sent",
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
    openedAt: null,
    connectedAt: null,
    briefs: [],
    audit: [],
    // Ask again: an earlier yes doesn't cover a new referral.
    learn: false,
    triedServiceIds: [...new Set([...doc.triedServiceIds, ...doc.briefs.map((b) => b.serviceId)])],
  };
  audit(created, "created");
  await store.create(created);
  return Response.json({ link: `/r/${token}` });
}
