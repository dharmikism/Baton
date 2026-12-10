import { getStore } from "@/lib/server/store";

/** Clears all demo referrals between rehearsals. */
export async function POST() {
  await getStore().reset();
  return Response.json({ ok: true });
}
