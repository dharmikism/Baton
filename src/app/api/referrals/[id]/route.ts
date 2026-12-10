import { getStore } from "@/lib/server/store";
import { referrerView } from "@/lib/server/views";

/** The referrer's status poll. Status only, never offices or shared details. */
export async function GET(_request: Request, ctx: RouteContext<"/api/referrals/[id]">) {
  const { id } = await ctx.params;
  const doc = await getStore().get(id);
  if (!doc) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(referrerView(doc), { headers: { "Cache-Control": "no-store" } });
}
