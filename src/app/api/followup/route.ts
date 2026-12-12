import { z } from "zod";
import { reviseSolution } from "@/lib/server/memory";
import { getStore } from "@/lib/server/store";
import { audit, bookedView, hashToken, isExpired } from "@/lib/server/views";

const FollowUpRequest = z.object({
  token: z.string().min(10),
  serviceId: z.string().min(1),
  outcome: z.enum(["helped", "not_yet"]),
});

/**
 * After the visit, the student says whether it helped. Offices and the
 * referrer never see this answer; the impact page shows only a total. If it
 * didn't help, the fix the office named stops counting for this student.
 */
export async function POST(request: Request) {
  const body = FollowUpRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { token, serviceId, outcome } = body.data;

  const store = getStore();
  const doc = await store.getByTokenHash(hashToken(token));
  if (!doc) return Response.json({ error: "This link isn't valid." }, { status: 404 });
  if (isExpired(doc)) return Response.json({ error: "This link has expired." }, { status: 410 });
  const brief = doc.briefs.find((b) => b.serviceId === serviceId);
  if (!brief) return Response.json({ error: "Not booked." }, { status: 404 });

  brief.outcome = outcome;
  audit(doc, "followed_up", serviceId);
  await store.update(doc);
  await reviseSolution(doc, serviceId);
  return Response.json({ booked: bookedView(doc, token) });
}
