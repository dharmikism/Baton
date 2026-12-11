import { connection } from "next/server";
import { getService } from "@/lib/catalog";
import { getStore } from "@/lib/server/store";

/**
 * The Relay's view of one referral: timings, how many stops, and, only after the
 * student approves, which offices got a brief and which field labels it holds.
 * Never the message, the needs, the student's name or any field value.
 */
export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id");
  const store = getStore();
  const doc = id ? await store.get(id) : (await store.recent(20)).find((d) => !d.simulated) ?? null;
  if (!doc) return Response.json({ referral: null }, { headers: { "Cache-Control": "no-store" } });

  return Response.json(
    {
      referral: {
        id: doc.id,
        role: doc.referrerRole,
        status: doc.status,
        source: doc.source,
        tone: doc.tone,
        stops: doc.routes.length,
        createdAt: doc.createdAt,
        openedAt: doc.openedAt,
        connectedAt: doc.connectedAt,
        offices:
          doc.status === "connected"
            ? doc.briefs.map((b) => ({
                office: b.office,
                service: getService(b.serviceId).name,
                shield: getService(b.serviceId).shield,
                fields: b.rows.map((r) => r.label),
                checkedIn: !!b.checkedInAt,
              }))
            : [],
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
