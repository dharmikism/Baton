import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ReferralDoc } from "../schemas";

/**
 * Storage for referrals. In-memory by default (one process, perfect for local demos);
 * Supabase when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set (needed on Vercel,
 * where requests can land on different instances). See supabase/schema.sql.
 */
export interface Store {
  create(doc: ReferralDoc): Promise<void>;
  get(id: string): Promise<ReferralDoc | null>;
  getByTokenHash(hash: string): Promise<ReferralDoc | null>;
  update(doc: ReferralDoc): Promise<void>;
  recent(limit: number): Promise<ReferralDoc[]>;
  reset(): Promise<void>;
}

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

class MemoryStore implements Store {
  private docs = new Map<string, ReferralDoc>();

  private purge() {
    const cutoff = Date.now() - RETENTION_MS;
    for (const [id, d] of this.docs) if (Date.parse(d.createdAt) < cutoff) this.docs.delete(id);
  }
  async create(doc: ReferralDoc) {
    this.docs.set(doc.id, structuredClone(doc));
  }
  async get(id: string) {
    const d = this.docs.get(id);
    return d ? structuredClone(d) : null;
  }
  async getByTokenHash(hash: string) {
    for (const d of this.docs.values()) if (d.tokenHash === hash) return structuredClone(d);
    return null;
  }
  async update(doc: ReferralDoc) {
    this.docs.set(doc.id, structuredClone(doc));
  }
  async recent(limit: number) {
    this.purge();
    return [...this.docs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((d) => structuredClone(d));
  }
  async reset() {
    this.docs.clear();
  }
}

const TABLE = "baton_referrals";

class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}

  private parse(row: { doc: unknown } | null): ReferralDoc | null {
    return row ? ReferralDoc.parse(row.doc) : null;
  }
  async create(doc: ReferralDoc) {
    const { error } = await this.db.from(TABLE).insert({
      id: doc.id,
      token_hash: doc.tokenHash,
      status: doc.status,
      created_at: doc.createdAt,
      doc,
    });
    if (error) throw new Error(`store.create: ${error.message}`);
  }
  async get(id: string) {
    const { data, error } = await this.db.from(TABLE).select("doc").eq("id", id).maybeSingle();
    if (error) throw new Error(`store.get: ${error.message}`);
    return this.parse(data);
  }
  async getByTokenHash(hash: string) {
    const { data, error } = await this.db.from(TABLE).select("doc").eq("token_hash", hash).maybeSingle();
    if (error) throw new Error(`store.getByTokenHash: ${error.message}`);
    return this.parse(data);
  }
  async update(doc: ReferralDoc) {
    const { error } = await this.db.from(TABLE).update({ status: doc.status, doc }).eq("id", doc.id);
    if (error) throw new Error(`store.update: ${error.message}`);
  }
  async recent(limit: number) {
    await this.db.from(TABLE).delete().lt("created_at", new Date(Date.now() - RETENTION_MS).toISOString());
    const { data, error } = await this.db
      .from(TABLE)
      .select("doc")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`store.recent: ${error.message}`);
    return (data ?? []).map((r) => ReferralDoc.parse(r.doc));
  }
  async reset() {
    const { error } = await this.db.from(TABLE).delete().neq("id", "");
    if (error) throw new Error(`store.reset: ${error.message}`);
  }
}

// Survive dev-server hot reloads.
const g = globalThis as unknown as { __batonStore?: Store };

export function getStore(): Store {
  if (!g.__batonStore) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    g.__batonStore = url && key
      ? new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }))
      : new MemoryStore();
  }
  return g.__batonStore;
}

export function storeKind(): "supabase" | "memory" {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "memory";
}
