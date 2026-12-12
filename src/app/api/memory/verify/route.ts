import { z } from "zod";
import { verify } from "@/lib/server/memory";
import { getSolution } from "@/lib/solutions";
import { getStore } from "@/lib/server/store";
import { audit } from "@/lib/server/views";

const VerifyRequest = z.object({
  referralId: z.string().min(1),
  briefId: z.string().min(1),
  verdict: z.enum(["right", "wrong"]),
  /** What helped, from the closed list for this service. Only with a "right" verdict. */
  solutionId: z.string().nullable().optional(),
});

/**
 * The office says whether it was the right place for this student. The verdict
 * is stored on the brief; routing memory learns from it only if the student
 * opted in, and never from safety or crisis referrals.
 */
export async function POST(request: Request) {
  const body = VerifyRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { referralId, briefId, verdict } = body.data;
  const solutionId = verdict === "right" ? (body.data.solutionId ?? null) : null;

  const store = getStore();
  const doc = await store.get(referralId);
  const brief = doc?.briefs.find((b) => b.id === briefId);
  if (!doc || !brief) return Response.json({ error: "Not found" }, { status: 404 });
  if (brief.verdict) return Response.json({ error: "Already marked." }, { status: 409 });

  if (solutionId && !getSolution(brief.serviceId, solutionId)) {
    return Response.json({ error: "Unknown solution for this service" }, { status: 400 });
  }

  brief.verdict = verdict;
  brief.solutionId = solutionId;
  audit(doc, "verified", brief.serviceId);
  await store.update(doc);
  const learned = await verify(doc, brief.serviceId, verdict, brief.outcome === "not_yet" ? null : solutionId);
  return Response.json({ ok: true, verdict, learned, optedIn: doc.learn });
}
