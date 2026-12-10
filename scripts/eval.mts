/**
 * Runs the 20 test messages through the real pipeline:
 *   browser scrub + crisis gate (imported directly) -> POST /api/triage on a running server.
 * Usage: start the app (start.bat or `npm run dev`), then `npm run eval` (or `node scripts/eval.mts [baseUrl]`).
 * Checks: crisis gate fires exactly on the crisis messages, the gate stays under 100 ms,
 * and at least one expected need is labelled for each non-crisis message.
 */
import { readFileSync } from "node:fs";
import { crisisMatches } from "../src/lib/crisis.ts";
import { scrub } from "../src/lib/scrub.ts";

interface Case {
  id: string;
  kind: "routine" | "mixed" | "crisis";
  role: string;
  text: string;
  expect: string[];
  crisis: boolean;
}

const base = process.argv[2] ?? "http://localhost:3000";
const cases: Case[] = JSON.parse(readFileSync(new URL("./test-messages.json", import.meta.url), "utf8"));

let failures = 0;
const rows: Record<string, string>[] = [];

for (const c of cases) {
  const t0 = performance.now();
  const gate = crisisMatches(c.text).length > 0;
  const gateMs = performance.now() - t0;
  const s = scrub(c.text);

  let source = "-";
  let needs: string[] = [];
  let routes: string[] = [];
  let serverCrisis = false;
  try {
    const res = await fetch(`${base}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scrubbedText: s.scrubbed, role: c.role }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    source = json.source;
    needs = json.triage.needs.map((n: { category: string }) => n.category);
    routes = json.routes.map((r: { serviceId: string }) => r.serviceId);
    serverCrisis = json.crisis;
  } catch (e) {
    console.error(`${c.id}: request failed (${e instanceof Error ? e.message : e}). Is the app running at ${base}?`);
    process.exit(2);
  }

  const problems: string[] = [];
  if (gate !== c.crisis) problems.push(c.crisis ? "gate MISSED crisis" : "gate false positive");
  if (gateMs > 100) problems.push(`gate slow (${gateMs.toFixed(1)} ms)`);
  if (c.crisis && !(gate || serverCrisis)) problems.push("no crisis card");
  if (c.expect.length && !needs.some((n) => c.expect.includes(n))) problems.push("no expected need");
  if (problems.length) failures++;

  rows.push({
    id: c.id,
    kind: c.kind,
    scrubbed: String(s.removed),
    gate: gate ? "CRISIS" : "",
    source,
    needs: needs.join(", "),
    routes: routes.join(" > "),
    result: problems.length ? `FAIL: ${problems.join("; ")}` : "ok",
  });
}

console.table(rows);
console.log(`\n${cases.length - failures}/${cases.length} passed${failures ? `, ${failures} failed` : ""}.`);
process.exit(failures ? 1 : 0);
