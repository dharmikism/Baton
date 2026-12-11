import { connection } from "next/server";
import { z } from "zod";
import { pollResults, resetPoll, vote } from "@/lib/server/poll";

const Vote = z.object({ choice: z.string().min(1).max(60) });

export async function GET() {
  await connection();
  return Response.json(pollResults(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const body = Vote.safeParse(await request.json().catch(() => null));
  if (!body.success || !vote(body.data.choice)) return Response.json({ error: "Invalid choice" }, { status: 400 });
  return Response.json({ ok: true });
}

export async function DELETE() {
  resetPoll();
  return Response.json({ ok: true });
}
