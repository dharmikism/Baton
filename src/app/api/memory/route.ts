import { connection } from "next/server";
import { memoryStats, precompute, resetMemory, seed, warmEmbedder } from "@/lib/server/memory";

/** Routing memory numbers and patterns for the impact page. Also warms the local model. */
export async function GET() {
  await connection();
  void warmEmbedder();
  return Response.json(await memoryStats(), { headers: { "Cache-Control": "no-store" } });
}

/** Load simulated verified cases (a previous term). Body: { count?: number, exclude?: serviceId[] }. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { count?: unknown; exclude?: unknown };
  const count = typeof body.count === "number" && body.count >= 0 ? Math.floor(body.count) : undefined;
  const exclude = Array.isArray(body.exclude) ? body.exclude.filter((x): x is string => typeof x === "string") : [];
  const added = await seed(count, exclude);
  await precompute();
  return Response.json({ added, ...(await memoryStats()) });
}

export async function DELETE() {
  await resetMemory();
  return Response.json({ ok: true });
}
