import { resetPoll } from "@/lib/server/poll";
import { getStore } from "@/lib/server/store";

/** Clears all demo referrals and the room poll between rehearsals. */
export async function POST() {
  await getStore().reset();
  resetPoll();
  return Response.json({ ok: true });
}
