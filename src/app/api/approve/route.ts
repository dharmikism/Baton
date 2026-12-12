import { buildBriefRows } from "@/lib/briefs";
import { ApproveRequest } from "@/lib/schemas";
import { getStore } from "@/lib/server/store";
import { audit, bookedView, hashToken, isExpired, newId, passToken, stopView } from "@/lib/server/views";

/**
 * Student taps Approve & Book. Only now is identity attached, and each office
 * gets its own scoped brief built from the catalog's field allowlist.
 */
export async function POST(request: Request) {
  const body = ApproveRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { token, studentName, choices, learn } = body.data;

  const store = getStore();
  const doc = await store.getByTokenHash(hashToken(token));
  if (!doc) return Response.json({ error: "This link isn't valid." }, { status: 404 });
  if (isExpired(doc)) return Response.json({ error: "This link has expired." }, { status: 410 });
  if (doc.status === "connected") return Response.json({ error: "Already booked." }, { status: 409 });

  const now = new Date();
  const approvedAt = now.toISOString();
  const briefs = [];
  for (const stop of doc.routes) {
    const choice = choices.find((c) => c.serviceId === stop.serviceId);
    if (!choice?.include) continue;
    const view = stopView(stop, now);
    const slot = choice.slot && view.slots.includes(choice.slot) ? choice.slot : view.slots[0];
    const id = newId("brf");
    briefs.push({
      id,
      passHash: hashToken(passToken(token, doc.id, id)),
      checkedInAt: null,
      verdict: null,
      solutionId: null,
      outcome: null,
      serviceId: stop.serviceId,
      office: view.service.office,
      rows: buildBriefRows({
        service: view.service,
        needCategories: stop.needCategories,
        tone: doc.tone,
        deadline: view.deadline,
        referrerRole: doc.referrerRole,
        scrubbedText: doc.scrubbedText,
        choice,
        studentName,
      }),
      studentName,
      slot,
      approvedAt,
    });
  }
  if (briefs.length === 0) return Response.json({ error: "Pick at least one stop." }, { status: 400 });

  doc.briefs = briefs;
  doc.status = "connected";
  doc.connectedAt = approvedAt;
  // Opt-in only, off unless the student ticks it.
  doc.learn = learn === true;
  for (const b of briefs) audit(doc, "approved", b.serviceId);
  await store.update(doc);

  return Response.json({ booked: bookedView(doc, token) });
}
