import { resetMemory } from "@/lib/server/memory";
import { resetPoll } from "@/lib/server/poll";
import { getStore } from "@/lib/server/store";

/** Clears all demo referrals, the room poll and routing memory between rehearsals. */
export async function POST() {
  await getStore().reset();
  resetPoll();
  await resetMemory();
  return Response.json({ ok: true });
}
