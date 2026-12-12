import { FRIEND_ROLE, SELF_ROLE } from "@/lib/categories";
import { crisisMatches } from "@/lib/crisis";
import { FRIEND_WORDS } from "@/lib/fallback";
import { rankRoutes } from "@/lib/rank";
import { TriageRequest } from "@/lib/schemas";
import { tagTriage, tagsAsText } from "@/lib/tags";
import { lookup, recordOutcome, warmEmbedder, type MemoryLookup } from "@/lib/server/memory";
import { triage } from "@/lib/server/triage";
import { stopView } from "@/lib/server/views";

/**
 * Takes already-scrubbed text, or (tag mode) observation tags only.
 * The original paste never reaches the server.
 *
 * Order: crisis text skips memory entirely. Otherwise staff-verified routing
 * memory goes first; if it covers every need it answers alone (no AI call).
 * If not, the AI (or demo cache / rules) runs and memory only steers which
 * office handles the needs it recognised.
 */
void warmEmbedder();

export async function POST(request: Request) {
  const body = TriageRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const req = body.data;

  const started = Date.now();
  let text: string;
  let result;
  let memory: MemoryLookup | null = null;
  if ("tags" in req) {
    // Tag mode: no text, no AI. Tags map to needs in code.
    text = tagsAsText(req.tags, req.role);
    result = { output: tagTriage(req.tags), source: "tags" as const };
  } else {
    text = req.scrubbedText;
    if (!req.skipMemory) memory = await lookup(text);
    if (memory?.output) {
      result = { output: memory.output, source: "memory" as const };
      recordOutcome("answered", memory.ms);
    } else {
      const a0 = Date.now();
      result = await triage(text, req.role);
      if (memory && memory.activePatterns > 0) {
        const kind = memory.matches.length ? "assisted" : result.source === "ai" ? "ai" : "none";
        recordOutcome(kind, memory.ms, result.source === "ai" ? Date.now() - a0 : 0);
      }
    }
  }
  const { source } = result;
  // A friend gets words to say, not a staff member's note. The AI writes them
  // itself; every other path uses the fixed friend wording.
  const output =
    req.role === FRIEND_ROLE && source !== "ai" ? { ...result.output, reply_draft: FRIEND_WORDS } : result.output;
  const aiMs = Date.now() - started;
  const r0 = performance.now();
  const prefer = memory?.prefer ?? {};
  const routes = rankRoutes(output, new Date(), prefer).map((r) => stopView(r));
  const rankMs = performance.now() - r0;

  // Second net: the keyword gate on the server, plus the safety label.
  const crisis = crisisMatches(text).length > 0 || output.needs.some((n) => n.category === "safety_concern");

  const memoryView = memory && {
    matches: memory.matches.map((m) => ({
      // Students see the fix, never another student's words.
      phrase: req.role === SELF_ROLE ? null : m.phrase,
      category: m.category, serviceId: m.serviceId, solution: m.solution, office: m.office, service: m.service,
      confirmations: m.confirmations, similarity: m.similarity, simulated: m.simulated,
    })),
    uncovered: memory.uncovered,
    matcher: memory.matcher,
    activePatterns: memory.activePatterns,
    ms: Math.round(memory.ms),
  };

  return Response.json({
    triage: output, source, routes, crisis, text, prefer, memory: memoryView,
    ms: Date.now() - started, aiMs, rankMs,
  });
}
