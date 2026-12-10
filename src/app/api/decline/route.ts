import { z } from "zod";
import { getStore } from "@/lib/server/store";
import { audit, hashToken } from "@/lib/server/views";

/** "No thanks". Nothing is sent to any office; the referrer only sees "Declined". */
export async function POST(request: Request) {
  const body = z.object({ token: z.string().min(10) }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const store = getStore();
  const doc = await store.getByTokenHash(hashToken(body.data.token));
  if (!doc) return Response.json({ error: "This link isn't valid." }, { status: 404 });
  if (doc.status !== "connected") {
    doc.status = "declined";
    audit(doc, "declined");
    await store.update(doc);
  }
  return Response.json({ status: doc.status });
}
