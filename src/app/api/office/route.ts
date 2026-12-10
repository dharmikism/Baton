import { connection } from "next/server";
import { getStore } from "@/lib/server/store";
import { officeBrief } from "@/lib/server/views";

/** Approved briefs for the demo office view. Nothing exists here before the student approves. */
export async function GET() {
  await connection();
  const docs = await getStore().recent(50);
  const briefs = docs
    .filter((d) => d.status === "connected" && !d.simulated)
    .flatMap((d) => d.briefs.map((b) => officeBrief(d, b)))
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt));
  return Response.json({ briefs }, { headers: { "Cache-Control": "no-store" } });
}
