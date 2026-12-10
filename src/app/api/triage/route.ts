import { crisisMatches } from "@/lib/crisis";
import { rankRoutes } from "@/lib/rank";
import { TriageRequest } from "@/lib/schemas";
import { triage } from "@/lib/server/triage";
import { stopView } from "@/lib/server/views";

/** Takes already-scrubbed text. The original paste never reaches the server. */
export async function POST(request: Request) {
  const body = TriageRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { scrubbedText, role } = body.data;

  const started = Date.now();
  const { output, source } = await triage(scrubbedText, role);
  const routes = rankRoutes(output).map((r) => stopView(r));

  // Second net: the keyword gate on the server, plus the AI's safety label.
  const crisis =
    crisisMatches(scrubbedText).length > 0 || output.needs.some((n) => n.category === "safety_concern");

  return Response.json({ triage: output, source, routes, crisis, ms: Date.now() - started });
}
