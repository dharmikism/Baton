import "server-only";
import path from "node:path";
import { createHash } from "node:crypto";
import type { NeedCategory } from "../categories";
import { SERVICES, getService } from "../catalog";
import { crisisMatches } from "../crisis";
import { rulesTriage } from "../fallback";
import type { ReferralDoc, TriageOutput } from "../schemas";
import { subjectAllows } from "../subjects";
import { SOLUTIONS, getSolution } from "../solutions";
import { createPersistence, type MemoryPersistence, type SavedPattern } from "./memory-store";
import seedFile from "@/data/memory-seed.json";

/**
 * Verified routing memory.
 *
 * What it stores: a short need phrase (already scrubbed, at most 140 chars),
 * the need label, the office that confirmed it was the right place, and which
 * fix from a closed list (solutions.ts) the office says helped.
 * Never the full message, a name, an ID or which student it came from (only a
 * one-way hash of the referral id, so one referral can't confirm twice).
 *
 * How it learns: only from referrals where the student ticked "let this help
 * route others", and only after the office itself marks "Right office". A
 * pattern answers new referrals only once K separate referrals confirmed it.
 * Safety concerns and crisis messages are never learned. A fix is shown only
 * once K separate referrals had the same one.
 *
 * Where it lives: in this process, saved through memory-store.ts so a restart
 * keeps it.
 *
 * How it matches: a small local embedding model (MiniLM, runs on this server,
 * no API call) compares each clause of a new message with active patterns. If
 * the model can't load, a word-overlap match takes over.
 */

/** Separate confirmations a pattern needs before it routes anyone. Same K as the impact page. */
export const K_VERIFY = 3;
/** Cosine similarity a clause needs to count as the same situation. Calibrated on scripts/memory-test.json. */
const MATCH_EMBED = 0.42;
/** Word-overlap fallback threshold (Dice on content words). */
const MATCH_LEXICAL = 0.5;
/** A new verified phrase this close to an existing pattern for the same office joins it. */
const MERGE = 0.75;
const MAX_PHRASE = 140;
/** A pattern still short of K after this long is deleted: it only ever held one or two students' words. */
const PENDING_DAYS = 180;
/** With shared storage, re-read what other server instances learned this often. */
const REFRESH_MS = 30_000;
const NEVER_LEARN: NeedCategory[] = ["safety_concern", "other"];

interface Pattern {
  id: string;
  phrase: string;
  category: NeedCategory;
  serviceId: string;
  /** Hashed referral ids that confirmed it. */
  confirmedBy: Set<string>;
  rejectedBy: Set<string>;
  /** Solution id -> hashed referral ids it helped. */
  solutions: Map<string, Set<string>>;
  simulated: boolean;
  createdAt: string;
  vec?: Float32Array | number[];
}

interface Stats {
  lookups: number;
  answered: number;
  assisted: number;
  memoryMs: number;
  aiCalls: number;
  aiMs: number;
  learned: number;
  rejected: number;
}

const freshStats = (): Stats => ({
  lookups: 0, answered: 0, assisted: 0, memoryMs: 0, aiCalls: 0, aiMs: 0, learned: 0, rejected: 0,
});

type Embedder = (texts: string[]) => Promise<number[][]>;

const g = globalThis as unknown as {
  __batonMemoryV2?: { patterns: Map<string, Pattern>; stats: Stats; loadedAt: number; loading: Promise<void> | null };
  __batonMemoryDb?: MemoryPersistence;
  __batonEmbedder?: Promise<Embedder | null>;
  __batonEmbedderReady?: boolean;
  __batonEmbedderError?: string;
  __batonEmbedderLoader?: number;
};

/** Bump when the loader changes, so a dev-server hot reload doesn't keep an old failed load. */
const LOADER_VERSION = 2;

function state() {
  g.__batonMemoryV2 ??= { patterns: new Map(), stats: freshStats(), loadedAt: 0, loading: null };
  return g.__batonMemoryV2;
}

// ---------- saving ----------

const db = () => (g.__batonMemoryDb ??= createPersistence());

const toSaved = (p: Pattern): SavedPattern => ({
  id: p.id, phrase: p.phrase, category: p.category, serviceId: p.serviceId,
  confirmedBy: [...p.confirmedBy], rejectedBy: [...p.rejectedBy],
  solutions: Object.fromEntries([...p.solutions].map(([id, refs]) => [id, [...refs]])),
  simulated: p.simulated, createdAt: p.createdAt,
});
const allSaved = () => [...state().patterns.values()].map(toSaved);

/** Routing keeps working from this process's copy if storage is down. */
async function persist(what: string, job: () => Promise<void>) {
  try {
    await job();
  } catch (err) {
    console.error(`[memory] could not ${what}:`, err instanceof Error ? err.message : err);
  }
}

/** Load saved patterns once, and again every REFRESH_MS (or on `force`) when storage is shared. */
async function ready(force = false) {
  const s = state();
  if (s.loading) await s.loading;
  if (s.loadedAt && !(db().shared && (force || Date.now() - s.loadedAt > REFRESH_MS))) return;
  s.loading ??= persist("load saved patterns", async () => {
    const saved = await db().load();
    const services = new Set(SERVICES.map((x) => x.id));
    const cutoff = Date.now() - PENDING_DAYS * 24 * 60 * 60 * 1000;
    const next = new Map<string, Pattern>();
    const expired: string[] = [];
    for (const p of saved) {
      if (p.confirmedBy.length < K_VERIFY && Date.parse(p.createdAt) < cutoff) {
        expired.push(p.id);
        continue;
      }
      // An office removed from the catalog can't be routed to.
      if (!services.has(p.serviceId)) continue;
      next.set(p.id, {
        ...p,
        confirmedBy: new Set(p.confirmedBy),
        rejectedBy: new Set(p.rejectedBy),
        solutions: new Map(Object.entries(p.solutions).map(([id, refs]) => [id, new Set(refs)])),
        vec: s.patterns.get(p.id)?.vec,
      });
    }
    s.patterns = next;
    if (expired.length) await db().remove(expired, allSaved);
  }).finally(() => {
    // Set even after a failure, so a storage outage doesn't slow every request.
    s.loadedAt = Date.now();
    s.loading = null;
  });
  await s.loading;
}

const hashRef = (id: string) => createHash("sha256").update(`baton-memory:${id}`).digest("hex").slice(0, 16);

// ---------- embedding ----------

/**
 * The library's own file cache hands back Node's pooled buffer, which inside
 * Next can carry extra bytes and break JSON parsing. This cache reads exact
 * bytes instead. Keys are hub URLs; files live at <dir>/<model>/<file>.
 */
async function fileCache(dir: string) {
  const fs = await import("node:fs/promises");
  const local = (key: string) => {
    const m = /^https?:\/\/[^/]+\/(.+?)\/resolve\/[^/]+\/(.+)$/.exec(key);
    return m ? path.join(dir, m[1], m[2]) : null;
  };
  return {
    async match(key: string) {
      const file = local(key);
      if (!file) return undefined;
      try {
        return new Response(new Uint8Array(await fs.readFile(file)));
      } catch {
        return undefined;
      }
    },
    async put(key: string, response: Response) {
      const file = local(key);
      if (!file) return;
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, new Uint8Array(await response.arrayBuffer()));
    },
  };
}

/** Load the local model once. Resolves to null if it can't load (offline first run, no native runtime). */
export function warmEmbedder(): Promise<Embedder | null> {
  if (process.env.BATON_MEMORY_EMBED === "off") return Promise.resolve(null);
  if (g.__batonEmbedderLoader !== LOADER_VERSION) {
    g.__batonEmbedderLoader = LOADER_VERSION;
    g.__batonEmbedder = undefined;
    g.__batonEmbedderReady = false;
    g.__batonEmbedderError = undefined;
  }
  g.__batonEmbedder ??= (async () => {
    try {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.useFSCache = false;
      env.useCustomCache = true;
      env.customCache = await fileCache(process.env.BATON_MODEL_DIR ?? path.join(process.cwd(), ".models"));
      const extract = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });
      const embed: Embedder = async (texts) =>
        (await extract(texts, { pooling: "mean", normalize: true })).tolist() as number[][];
      await embed(["warm up"]);
      g.__batonEmbedderReady = true;
      return embed;
    } catch (err) {
      g.__batonEmbedderError = err instanceof Error ? err.message : String(err);
      console.error("[memory] embedding model unavailable, using word overlap:", g.__batonEmbedderError);
      // Try again later (e.g. the first download failed while offline).
      setTimeout(() => {
        g.__batonEmbedder = undefined;
        g.__batonEmbedderError = undefined;
      }, 60_000);
      return null;
    }
  })();
  return g.__batonEmbedder;
}

/** The model if it's ready within `waitMs`, else null (word overlap is used instead). */
async function embedder(waitMs: number): Promise<Embedder | null> {
  const loading = warmEmbedder();
  if (g.__batonEmbedderReady) return loading;
  return Promise.race([loading, new Promise<null>((r) => setTimeout(() => r(null), waitMs))]);
}

export function matcherKind(): "semantic" | "loading" | "words" {
  if (g.__batonEmbedderReady) return "semantic";
  if (process.env.BATON_MEMORY_EMBED === "off" || g.__batonEmbedderError) return "words";
  return "loading";
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

const STOP = new Set(
  "i me my im i'm a an the and or but so to of in on at for with is am are was were be been it its this that these those have has had do does did not no can't cant dont don't just really very too also from by as up out about into than then there here what which who when where how all any some more most much now still again ke ka ki hai hain se ko mein main nahi aur bhi".split(" "),
);
const words = (s: string) =>
  new Set(
    s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9ऀ-ॿ]+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, "")),
  );
function lexical(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return (2 * both) / (A.size + B.size);
}

// ---------- text helpers ----------

/** Sentences and joined clauses ("..., and ...", "...; ..."). Each is an exact substring of the text. */
export function clauses(text: string): string[] {
  return text
    // Sentences, "; ", ", and/but/so ...", and "and" when a new clause starts ("... and I've ...").
    .split(/(?<=[.?!])\s+|;\s*|,\s*(?:and|but|so|plus)\s+|\s+(?:and|but)\s+(?=(?:i|i'm|i've|i'd|i'll|my|me|we|our|now|also)\b)|\n+/i)
    .map((s) => s.trim())
    .filter((s) => s.replace(/\[[A-Z]+\]/g, "").trim().length > 3);
}

/** A storable phrase: identifier tokens removed, short. Null if too little is left. */
function cleanPhrase(evidence: string): string | null {
  const p = evidence.replace(/\[[A-Z_]+\]/g, "").replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,;:-]+$/g, "").trim();
  if (p.split(" ").length < 3) return null;
  return p.length > MAX_PHRASE ? p.slice(0, MAX_PHRASE).replace(/\s+\S*$/, "") + "…" : p;
}

/** The fix that helped most, once K separate referrals had it. */
function topSolution(p: Pattern): { id: string; label: string; count: number } | null {
  let best: { id: string; label: string; count: number } | null = null;
  for (const [id, refs] of p.solutions) {
    const known = getSolution(p.serviceId, id);
    if (known && refs.size >= K_VERIFY && refs.size > (best?.count ?? 0)) best = { ...known, count: refs.size };
  }
  return best;
}

const isActive = (p: Pattern) => p.confirmedBy.size >= K_VERIFY && p.rejectedBy.size * 2 < p.confirmedBy.size;

async function vecFor(p: Pattern, embed: Embedder | null) {
  if (!p.vec && embed) p.vec = (await embed([p.phrase]))[0];
  return p.vec;
}

// ---------- retrieval ----------

export interface MemoryMatch {
  clause: string;
  phrase: string;
  category: NeedCategory;
  serviceId: string;
  office: string;
  service: string;
  confirmations: number;
  /** What the office said helped, if K separate referrals had the same fix. */
  solution: { id: string; label: string; count: number } | null;
  similarity: number;
  simulated: boolean;
}

export interface MemoryLookup {
  /** Memory handled the whole message: no AI call needed. */
  output: TriageOutput | null;
  /** Verified office per need, used to steer ranking even when the AI runs. */
  prefer: Partial<Record<NeedCategory, string>>;
  matches: MemoryMatch[];
  /** Needs the keyword check saw that no matched office covers (why the AI was still asked). */
  uncovered: NeedCategory[];
  matcher: "semantic" | "words";
  activePatterns: number;
  ms: number;
}

const SUMMARY =
  "Offices confirmed these were the right places for students in a very similar spot, so you're starting where it actually helped.";

/** Clause-level nearest neighbour over active patterns. Never runs on crisis text. */
export async function lookup(scrubbedText: string): Promise<MemoryLookup> {
  const t0 = performance.now();
  await ready();
  const s = state();
  const active = [...s.patterns.values()].filter(isActive);
  const empty = (matcher: "semantic" | "words"): MemoryLookup => ({
    output: null, prefer: {}, matches: [], uncovered: [], matcher, activePatterns: active.length,
    ms: performance.now() - t0,
  });
  if (active.length === 0 || crisisMatches(scrubbedText).length > 0) return empty(g.__batonEmbedderReady ? "semantic" : "words");
  s.stats.lookups++;

  const embed = await embedder(3500);
  const matcher = embed ? "semantic" : "words";
  const parts = clauses(scrubbedText);
  const partVecs = embed ? await embed(parts) : null;
  const vecs = embed ? await Promise.all(active.map((p) => vecFor(p, embed))) : null;

  const matches: MemoryMatch[] = [];
  parts.forEach((clause, i) => {
    let best: { p: Pattern; sim: number } | null = null;
    active.forEach((p, j) => {
      // Close in meaning isn't enough if the student names another office's subject.
      if (!subjectAllows(clause, p.serviceId)) return;
      const sim = partVecs && vecs?.[j] ? dot(partVecs[i], vecs[j]!) : lexical(clause, p.phrase);
      if (!best || sim > best.sim) best = { p, sim };
    });
    const b = best as { p: Pattern; sim: number } | null;
    if (!b || b.sim < (embed ? MATCH_EMBED : MATCH_LEXICAL)) return;
    const svc = getService(b.p.serviceId);
    matches.push({
      clause, phrase: b.p.phrase, category: b.p.category, serviceId: b.p.serviceId,
      office: svc.office, service: svc.name, confirmations: b.p.confirmedBy.size,
      solution: topSolution(b.p), similarity: Math.round(b.sim * 100) / 100, simulated: b.p.simulated,
    });
  });

  if (matches.length === 0) return { ...empty(matcher), ms: performance.now() - t0 };

  // One need per category: the strongest clause wins.
  const byCat = new Map<NeedCategory, MemoryMatch>();
  for (const m of matches) {
    const cur = byCat.get(m.category);
    if (!cur || m.similarity > cur.similarity) byCat.set(m.category, m);
  }
  const chosen = [...byCat.values()].sort((a, b) => b.similarity - a.similarity).slice(0, 3);
  const prefer = Object.fromEntries(chosen.map((m) => [m.category, m.serviceId])) as MemoryLookup["prefer"];

  // Coverage check: if the keyword rules see a need that no verified case
  // matched, memory doesn't answer alone and the AI is still asked.
  const rules = rulesTriage(scrubbedText);
  const covered = new Set(chosen.map((m) => m.category));
  const uncovered = rules.needs.map((n) => n.category).filter((c) => c !== "other" && !covered.has(c));

  const output: TriageOutput | null = uncovered.length
    ? null
    : {
        needs: chosen.map((m) => ({ category: m.category, confidence: Math.min(0.95, m.similarity + 0.2), evidence: m.clause })),
        tone: rules.tone === "urgent" ? "urgent" : chosen.length >= 2 ? "concerned" : "routine",
        summary_for_student: SUMMARY,
        reply_draft: rules.reply_draft,
      };

  return { output, prefer, matches: chosen, uncovered, matcher, activePatterns: active.length, ms: performance.now() - t0 };
}

/** Record how a triage was answered, for the "AI calls avoided" numbers. */
export function recordOutcome(kind: "answered" | "assisted" | "ai" | "none", memoryMs: number, aiMs = 0) {
  const st = state().stats;
  st.memoryMs += memoryMs;
  if (kind === "answered") st.answered++;
  if (kind === "assisted") st.assisted++;
  if (kind === "assisted" || kind === "ai") {
    st.aiCalls++;
    st.aiMs += aiMs;
  }
}

// ---------- learning ----------

/**
 * The office marked a brief "Right office" or "Not the right office". Learns
 * only if the student opted in, and never from safety or crisis referrals.
 * `solutionId` is what the office says helped, from the closed list.
 * Returns how many phrases were added or confirmed.
 */
export async function verify(
  doc: ReferralDoc,
  serviceId: string,
  verdict: "right" | "wrong",
  solutionId: string | null = null,
): Promise<number> {
  if (!doc.learn || doc.simulated) return 0;
  if (crisisMatches(doc.scrubbedText).length > 0) return 0;
  if (doc.needs.some((n) => n.category === "safety_concern")) return 0;
  const stop = doc.routes.find((r) => r.serviceId === serviceId);
  if (!stop) return 0;

  await ready(true);
  const s = state();
  const embed = await embedder(5000);
  const ref = hashRef(doc.id);
  const changed = new Set<Pattern>();

  for (const need of doc.needs) {
    if (NEVER_LEARN.includes(need.category) || !stop.needCategories.includes(need.category)) continue;
    const phrase = cleanPhrase(need.evidence);
    if (!phrase) continue;

    // Join an existing pattern for the same office and need if it says the same thing.
    const same = [...s.patterns.values()].filter((p) => p.serviceId === serviceId && p.category === need.category);
    let target: Pattern | null = null;
    if (same.length) {
      const v = embed ? (await embed([phrase]))[0] : null;
      let best = 0;
      for (const p of same) {
        const pv = await vecFor(p, embed);
        const sim = v && pv ? dot(v, pv) : lexical(phrase, p.phrase);
        if (sim > best) [best, target] = [sim, p];
      }
      if (best < (embed ? MERGE : 0.7)) target = null;
    }

    if (verdict === "wrong") {
      if (target && !target.rejectedBy.has(ref)) {
        target.rejectedBy.add(ref);
        s.stats.rejected++;
        changed.add(target);
      }
      continue;
    }
    if (!target) {
      target = {
        id: `pat_${createHash("sha256").update(`${serviceId}|${need.category}|${phrase}`).digest("hex").slice(0, 10)}`,
        phrase, category: need.category, serviceId, confirmedBy: new Set(), rejectedBy: new Set(),
        solutions: new Map(), simulated: false, createdAt: new Date().toISOString(),
      };
      s.patterns.set(target.id, target);
    }
    if (!target.confirmedBy.has(ref)) {
      target.confirmedBy.add(ref);
      s.stats.learned++;
      changed.add(target);
      if (solutionId && getSolution(serviceId, solutionId)) {
        target.solutions.set(solutionId, (target.solutions.get(solutionId) ?? new Set()).add(ref));
      }
    }
  }
  if (changed.size) await persist("save what was learned", () => db().save([...changed].map(toSaved), allSaved));
  return changed.size;
}

/**
 * The student answered "did this help?". A fix they say didn't help stops
 * counting for their referral; if they change their mind it counts again.
 * The office confirmation itself stays: it was still the right place to ask.
 */
export async function reviseSolution(doc: ReferralDoc, serviceId: string): Promise<void> {
  const brief = doc.briefs.find((b) => b.serviceId === serviceId);
  if (!doc.learn || doc.simulated || !brief?.solutionId || !getSolution(serviceId, brief.solutionId)) return;
  await ready(true);
  const ref = hashRef(doc.id);
  const changed: Pattern[] = [];
  for (const p of state().patterns.values()) {
    if (p.serviceId !== serviceId || !p.confirmedBy.has(ref)) continue;
    const refs = p.solutions.get(brief.solutionId) ?? new Set<string>();
    if (brief.outcome === "not_yet") refs.delete(ref);
    else refs.add(ref);
    p.solutions.set(brief.solutionId, refs);
    changed.push(p);
  }
  if (changed.length) await persist("save a student's follow-up", () => db().save(changed.map(toSaved), allSaved));
}

// ---------- seed, reset, stats ----------

interface SeedCase { phrase: string; category: NeedCategory; serviceId: string; confirmations: number; /** Defaults to the service's first solution. */ solution?: string }
const SEED = (seedFile as { cases: SeedCase[] }).cases;

/** Seed cases in round-robin order across offices, so a small count still covers many of them. */
export function seedOrder(): SeedCase[] {
  const byService = new Map<string, SeedCase[]>();
  for (const c of SEED) byService.set(c.serviceId, [...(byService.get(c.serviceId) ?? []), c]);
  const lists = [...byService.values()];
  const out: SeedCase[] = [];
  for (let i = 0; out.length < SEED.length; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

/** Embed every pattern now, so the first live lookup doesn't pay for it. */
export async function precompute() {
  const embed = await warmEmbedder();
  if (!embed) return;
  const missing = [...state().patterns.values()].filter((p) => !p.vec);
  if (!missing.length) return;
  const vecs = await embed(missing.map((p) => p.phrase));
  missing.forEach((p, i) => (p.vec = vecs[i]));
}

/** Load simulated verified cases (labelled as such everywhere they show). `exclude` leaves offices out, for the eval. */
export async function seed(count = SEED.length, exclude: string[] = []): Promise<number> {
  await ready();
  const s = state();
  const added: Pattern[] = [];
  const valid = new Set(SERVICES.map((x) => x.id));
  for (const c of seedOrder().slice(0, count)) {
    if (!valid.has(c.serviceId) || exclude.includes(c.serviceId)) continue;
    const id = `sim_${createHash("sha256").update(c.phrase).digest("hex").slice(0, 10)}`;
    if (s.patterns.has(id)) continue;
    const refs = Array.from({ length: c.confirmations }, (_, k) => `sim-${id}-${k}`);
    const solution = c.solution ?? SOLUTIONS[c.serviceId]?.[0]?.id;
    const pattern: Pattern = {
      id, phrase: c.phrase, category: c.category, serviceId: c.serviceId,
      confirmedBy: new Set(refs), rejectedBy: new Set(),
      solutions: new Map(solution ? [[solution, new Set(refs)]] : []),
      simulated: true, createdAt: new Date().toISOString(),
    };
    s.patterns.set(id, pattern);
    added.push(pattern);
  }
  if (added.length) await persist("save the simulated cases", () => db().save(added.map(toSaved), allSaved));
  return added.length;
}

/** Forget everything, saved patterns included. */
export async function resetMemory() {
  await ready();
  const s = state();
  s.patterns.clear();
  s.stats = freshStats();
  await persist("clear saved patterns", () => db().clear());
}

export async function memoryStats() {
  await ready();
  const s = state();
  const all = [...s.patterns.values()];
  const active = all.filter(isActive);
  const st = s.stats;
  const triages = st.answered + st.aiCalls;
  return {
    k: K_VERIFY,
    matcher: matcherKind(),
    matcherError: g.__batonEmbedderError ?? null,
    activeCount: active.length,
    pendingCount: all.length - active.length,
    simulatedCount: all.filter((p) => p.simulated).length,
    /** Active patterns only: these have K separate confirmations, so a phrase can be shown. */
    active: active
      .sort((a, b) => b.confirmedBy.size - a.confirmedBy.size)
      .map((p) => {
        const svc = getService(p.serviceId);
        return {
          id: p.id, phrase: p.phrase, category: p.category, office: svc.office, service: svc.name,
          confirmations: p.confirmedBy.size, rejections: p.rejectedBy.size,
          solution: topSolution(p), simulated: p.simulated,
        };
      }),
    /** Pending: progress only, never the phrase (one or two students could be recognised). */
    pending: all.filter((p) => !isActive(p)).map((p) => ({
      id: p.id, office: getService(p.serviceId).office, confirmations: p.confirmedBy.size,
    })),
    stats: {
      lookups: st.lookups,
      answered: st.answered,
      assisted: st.assisted,
      aiCalls: st.aiCalls,
      aiAvoided: st.answered,
      avoidedPct: triages ? Math.round((st.answered / triages) * 100) : 0,
      avgMemoryMs: st.lookups ? Math.round(st.memoryMs / st.lookups) : 0,
      avgAiMs: st.aiCalls ? Math.round(st.aiMs / st.aiCalls) : 0,
      learned: st.learned,
      rejected: st.rejected,
    },
  };
}
export type MemoryStats = Awaited<ReturnType<typeof memoryStats>>;
