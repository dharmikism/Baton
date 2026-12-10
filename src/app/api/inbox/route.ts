import { connection } from "next/server";
import { getStore } from "@/lib/server/store";

/**
 * Demo-only phone inbox. Stands in for the SMS or email that would carry the
 * consent link, so the stage demo doesn't depend on a carrier.
 */
export async function GET() {
  await connection();
  const docs = await getStore().recent(10);
  const messages = docs
    .filter((d) => d.demoInboxToken)
    .map((d) => ({
      id: d.id,
      createdAt: d.createdAt,
      from: d.referrerRole,
      text: d.replyText,
      link: `/r/${d.demoInboxToken}`,
    }));
  return Response.json({ messages }, { headers: { "Cache-Control": "no-store" } });
}
