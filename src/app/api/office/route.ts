import { connection } from "next/server";
import { getStore } from "@/lib/server/store";

/** Approved briefs for the demo office view. Nothing exists here before the student approves. */
export async function GET() {
  await connection();
  const docs = await getStore().recent(50);
  const briefs = docs
    .filter((d) => d.status === "connected")
    .flatMap((d) => d.briefs.map((b) => ({ ...b, referralId: d.id })))
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt));
  return Response.json({ briefs }, { headers: { "Cache-Control": "no-store" } });
}
