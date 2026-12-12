import "server-only";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NeedCategory } from "../categories";

/** One learned pattern as it is saved. Referral ids are one-way hashes. */
export const SavedPattern = z.object({
  id: z.string(),
  phrase: z.string(),
  category: NeedCategory,
  serviceId: z.string(),
  confirmedBy: z.array(z.string()),
  rejectedBy: z.array(z.string()),
  /** Solution id -> hashed referrals it helped. */
  solutions: z.record(z.string(), z.array(z.string())).default({}),
  simulated: z.boolean(),
  createdAt: z.string(),
});
export type SavedPattern = z.infer<typeof SavedPattern>;

/**
 * Keeps routing memory across restarts. A JSON file locally; the
 * baton_memory table when Supabase is configured.
 */
export interface MemoryPersistence {
  /** True if other server instances can write too, so it must be re-read. */
  shared: boolean;
  load(): Promise<SavedPattern[]>;
  save(changed: SavedPattern[], all: () => SavedPattern[]): Promise<void>;
  remove(ids: string[], all: () => SavedPattern[]): Promise<void>;
  clear(): Promise<void>;
}

class FilePersistence implements MemoryPersistence {
  shared = false;
  private queue: Promise<void> = Promise.resolve();
  private file = path.join(process.env.BATON_DATA_DIR ?? path.join(process.cwd(), ".data"), "routing-memory.json");

  async load() {
    const fs = await import("node:fs/promises");
    let raw: string;
    try {
      raw = await fs.readFile(this.file, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw err;
    }
    try {
      return z.array(SavedPattern).parse(JSON.parse(raw));
    } catch {
      // Keep the unreadable file for a look, rather than overwriting it.
      const aside = `${this.file}.unreadable-${Date.now()}`;
      await fs.rename(this.file, aside);
      console.error(`[memory] saved file was unreadable, moved to ${aside}`);
      return [];
    }
  }
  /** Writes run one at a time, through a temp file, so a crash can't leave half a file. */
  private write(all: () => SavedPattern[]) {
    const next = this.queue.then(async () => {
      const fs = await import("node:fs/promises");
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      await fs.writeFile(`${this.file}.tmp`, JSON.stringify(all(), null, 1));
      await fs.rename(`${this.file}.tmp`, this.file);
    });
    this.queue = next.catch(() => {});
    return next;
  }
  save(_changed: SavedPattern[], all: () => SavedPattern[]) {
    return this.write(all);
  }
  remove(_ids: string[], all: () => SavedPattern[]) {
    return this.write(all);
  }
  clear() {
    return this.write(() => []);
  }
}

const TABLE = "baton_memory";

class SupabasePersistence implements MemoryPersistence {
  shared = true;
  constructor(private db: SupabaseClient) {}

  async load() {
    const { data, error } = await this.db.from(TABLE).select("pattern");
    if (error) throw new Error(`memory.load: ${error.message}`);
    return (data ?? []).map((r) => SavedPattern.parse(r.pattern));
  }
  async save(changed: SavedPattern[]) {
    if (!changed.length) return;
    const { error } = await this.db.from(TABLE).upsert(changed.map((p) => ({ id: p.id, pattern: p })));
    if (error) throw new Error(`memory.save: ${error.message}`);
  }
  async remove(ids: string[]) {
    if (!ids.length) return;
    const { error } = await this.db.from(TABLE).delete().in("id", ids);
    if (error) throw new Error(`memory.remove: ${error.message}`);
  }
  async clear() {
    const { error } = await this.db.from(TABLE).delete().neq("id", "");
    if (error) throw new Error(`memory.clear: ${error.message}`);
  }
}

export function createPersistence(): MemoryPersistence {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key
    ? new SupabasePersistence(createClient(url, key, { auth: { persistSession: false } }))
    : new FilePersistence();
}
