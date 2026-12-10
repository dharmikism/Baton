import { connection } from "next/server";
import { computeImpact } from "@/lib/server/impact";
import { getStore } from "@/lib/server/store";

/** Aggregates only, with small counts suppressed. No text or identities leave this route. */
export async function GET() {
  await connection();
  const docs = await getStore().recent(1000);
  return Response.json(computeImpact(docs), { headers: { "Cache-Control": "no-store" } });
}
