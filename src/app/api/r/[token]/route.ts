import { getStore } from "@/lib/server/store";
import { audit, hashToken, isExpired, studentView } from "@/lib/server/views";

/** The student's consent page data. Opening it flips the referrer's status to "Opened". */
export async function GET(_request: Request, ctx: RouteContext<"/api/r/[token]">) {
  const { token } = await ctx.params;
  const store = getStore();
  const doc = await store.getByTokenHash(hashToken(token));
  if (!doc) return Response.json({ error: "This link isn't valid." }, { status: 404 });
  if (isExpired(doc)) return Response.json({ error: "This link has expired." }, { status: 410 });

  if (doc.status === "sent") {
    doc.status = "opened";
    doc.openedAt = new Date().toISOString();
    audit(doc, "opened");
    await store.update(doc);
  }
  return Response.json(studentView(doc, token), { headers: { "Cache-Control": "no-store" } });
}
