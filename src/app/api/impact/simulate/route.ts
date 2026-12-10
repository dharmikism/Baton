import { computeImpact, simulateTerm } from "@/lib/server/impact";
import { getStore } from "@/lib/server/store";

/** Demo only: load a clearly flagged simulated term so the dashboard has a shape on stage. */
export async function POST() {
  const store = getStore();
  const existing = await store.recent(1000);
  if (existing.some((d) => d.simulated)) {
    return Response.json({ error: "A simulated term is already loaded. Reset demo data to clear it." }, { status: 409 });
  }
  for (const doc of simulateTerm()) await store.create(doc);
  return Response.json(computeImpact(await store.recent(1000)));
}
