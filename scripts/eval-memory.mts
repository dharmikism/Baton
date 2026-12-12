/**
 * Routing memory learning curve. For 0, 10, 25 and all simulated verified
 * cases, runs the held-out messages in scripts/memory-test.json (worded
 * differently from every stored phrase) and reports:
 *   - answered by memory: no AI call was made
 *   - memory precision: of those, how many reached every expected office
 *   - routing accuracy: expected offices reached, whatever answered
 *   - false answers: off-topic messages memory wrongly answered
 *
 * Usage: node scripts/eval-memory.mts [baseUrl]   (default http://localhost:3000)
 * ERASES routing memory on that server, saved patterns included. To keep them,
 * run it against a server started with BATON_DATA_DIR set to another folder.
 */
import { readFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
type Case = { id: string; text: string; expect: [string, string][] | "none" };
const cases = (JSON.parse(readFileSync(new URL("./memory-test.json", import.meta.url), "utf8")) as { cases: Case[] }).cases;

async function call(path: string, method: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status}`);
  return res.json();
}

const steps = [0, 10, 25, 1000];
const rows: string[][] = [];

for (const n of steps) {
  await call("/api/memory", "DELETE");
  const seeded = n ? ((await call("/api/memory", "POST", { count: n })) as { activeCount: number }).activeCount : 0;
  let answered = 0, precise = 0, reached = 0, falseAnswers = 0, memMs = 0;
  const positives = cases.filter((c) => c.expect !== "none");
  for (const c of cases) {
    const r = await call("/api/triage", "POST", { scrubbedText: c.text, role: "Professor" });
    // A stop Relay handed to a backup (no slot within 48 h) still counts for the office it replaced.
    const ids: string[] = r.routes.flatMap((s: { serviceId: string; reroutedFrom?: string | null }) =>
      s.reroutedFrom ? [s.serviceId, s.reroutedFrom] : [s.serviceId],
    );
    if (r.memory) memMs += r.memory.ms;
    if (c.expect === "none") {
      if (r.source === "memory") falseAnswers++;
      continue;
    }
    const ok = c.expect.every(([, svc]) => ids.includes(svc)) ||
      // Either-of cases (same office, two possible labels).
      (c.expect.length > 1 && new Set(c.expect.map((e) => e[1])).size === 1 && ids.includes(c.expect[0][1]));
    if (ok) reached++;
    if (r.source === "memory") {
      answered++;
      if (ok) precise++;
    }
  }
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  rows.push([
    String(seeded),
    `${answered}/${positives.length} (${pct(answered, positives.length)})`,
    answered ? `${precise}/${answered} (${pct(precise, answered)})` : "–",
    `${reached}/${positives.length} (${pct(reached, positives.length)})`,
    `${falseAnswers}/${cases.length - positives.length}`,
    `${Math.round(memMs / cases.length)} ms`,
  ]);
}
// Sparse memory: every office is learned EXCEPT the ones this message needs.
// The only right answer is to not suggest anything for it, so each match is a mistake.
// `fresh` messages were written after the subject veto, to check it isn't just fitted to the cases above.
const fresh = (JSON.parse(readFileSync(new URL("./memory-test.json", import.meta.url), "utf8")) as { fresh: Case[] }).fresh;
async function sparse(set: Case[]) {
  const wrong: string[] = [];
  for (const c of set) {
    if (c.expect === "none") continue;
    await call("/api/memory", "DELETE");
    await call("/api/memory", "POST", { exclude: c.expect.map((e) => e[1]) });
    const r = await call("/api/triage", "POST", { scrubbedText: c.text, role: "Professor" });
    const m = (r.memory?.matches ?? []) as { service: string; similarity: number }[];
    if (m.length) wrong.push(`${c.id} -> ${m.map((x) => `${x.service} (${x.similarity})`).join(", ")}`);
  }
  return wrong;
}
const sparseMain = await sparse(cases);
const sparseFresh = await sparse(fresh);
await call("/api/memory", "DELETE");

const head = ["Verified patterns", "AI calls avoided", "Memory precision", "Right offices reached", "False answers", "Avg memory time"];
const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i])).join("  ");
console.log(`Routing memory learning curve: ${cases.length} held-out messages against ${base}\n`);
console.log(line(head));
console.log(widths.map((w) => "-".repeat(w)).join("  "));
for (const r of rows) console.log(line(r));
const positivesCount = cases.filter((c) => c.expect !== "none").length;
console.log(`\nRight office never learned (should stay quiet): ${sparseMain.length}/${positivesCount} wrong suggestions, fresh set ${sparseFresh.length}/${fresh.length}`);
for (const w of [...sparseMain, ...sparseFresh]) console.log(`  ${w}`);
console.log("\nWithout memory, needs come from the AI if a key is set, otherwise the demo cache or keyword rules.");
