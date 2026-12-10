import { FRIEND_ROLE } from "@/lib/categories";
import { crisisMatches } from "@/lib/crisis";
import { FRIEND_WORDS } from "@/lib/fallback";
import { rankRoutes } from "@/lib/rank";
import { TriageRequest } from "@/lib/schemas";
import { tagTriage, tagsAsText } from "@/lib/tags";
import { triage } from "@/lib/server/triage";
import { stopView } from "@/lib/server/views";

/**
 * Takes already-scrubbed text, or (tag mode) observation tags only.
 * The original paste never reaches the server.
 */
export async function POST(request: Request) {
  const body = TriageRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const req = body.data;

  const started = Date.now();
  let text: string;
  let result;
  if ("tags" in req) {
    // Tag mode: no text, no AI. Tags map to needs in code.
    text = tagsAsText(req.tags, req.role);
    result = { output: tagTriage(req.tags), source: "tags" as const };
  } else {
    text = req.scrubbedText;
    result = await triage(text, req.role);
  }
  const { source } = result;
  // A friend gets words to say, not a staff member's note. The AI writes them
  // itself; every other path uses the fixed friend wording.
  const output =
    req.role === FRIEND_ROLE && source !== "ai" ? { ...result.output, reply_draft: FRIEND_WORDS } : result.output;
  const aiMs = Date.now() - started;
  const r0 = performance.now();
  const routes = rankRoutes(output).map((r) => stopView(r));
  const rankMs = performance.now() - r0;

  // Second net: the keyword gate on the server, plus the safety label.
  const crisis = crisisMatches(text).length > 0 || output.needs.some((n) => n.category === "safety_concern");

  return Response.json({ triage: output, source, routes, crisis, text, ms: Date.now() - started, aiMs, rankMs });
}
