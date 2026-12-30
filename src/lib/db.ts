/* MongoDB data layer.
 *
 * - Connects with MONGODB_URI (database name from the URI path or MONGODB_DB, default "buildpro").
 * - Every record keeps a small numeric `id` (from an atomic counter) next to Mongo's own _id, so links such as
 *   /projects/12 stay short and stable.
 * - Related lists that always travel with their parent (invoice lines, bill lines, quotation lines, tender bidders)
 *   are embedded in the parent document, so saving them is a single atomic write.
 */
import type { Collection, Db, MongoClient } from 'mongodb';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Doc = Record<string, any>;
export type Filter = Record<string, any>;
type FindOpts = { sort?: Record<string, 1 | -1>; limit?: number };

type Handle = { db: Db | any; client?: MongoClient; ready: Promise<void> };
const g = globalThis as unknown as { __bpMongo?: Promise<Handle> };

const UNIQUE: [string, Record<string, 1>][] = [
  ['users', { email: 1 }], ['projects', { code: 1 }], ['invoices', { inv_no: 1 }], ['vendor_bills', { vendor_id: 1, bill_no: 1 } as any],
  ['tenders', { tender_no: 1 }], ['materials', { name: 1 }], ['attendance', { worker_id: 1, att_date: 1 } as any],
];
const ID_COLLECTIONS = [
  'users', 'clients', 'vendors', 'projects', 'boq_items', 'materials', 'stock_moves', 'vendor_bills', 'vendor_payments', 'workers',
  'attendance', 'labour_advances', 'wage_payments', 'invoices', 'client_receipts', 'expenses', 'documents', 'equipment_logs',
  'quotations', 'tenders', 'document_files', 'bank_accounts', 'bank_transactions', 'rate_contracts', 'maintenance_costs', 'dept_expenses', 'ca_expenses', 'dev_expenses',
];

async function connect(): Promise<Handle> {
  if (process.env.BUILDPRO_MEMORY_DB) {
    // Test-only stand-in used by the automated checks; never used in production.
    const { MemoryDb } = await import('./memdb');
    return { db: new MemoryDb(process.env.BUILDPRO_MEMORY_DB), ready: Promise.resolve() };
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set. Add your MongoDB connection string to .env (see .env.example).');
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || undefined);
  const ready = (async () => {
    for (const [c, keys] of UNIQUE) await db.collection(c).createIndex(keys, { unique: true, name: 'uniq_' + Object.keys(keys).join('_') });
    for (const c of ID_COLLECTIONS) await db.collection(c).createIndex({ id: 1 }, { unique: true, name: 'uniq_id' });
    await db.collection('stock_moves').createIndex({ material_id: 1, project_id: 1, move_date: 1 });
    await db.collection('documents').createIndex({ project_id: 1, kind: 1 });
    // Speed-ups for the lookups the pages make most (by project, by date, files by document).
    for (const c of ['boq_items', 'invoices', 'client_receipts', 'equipment_logs', 'bank_transactions', 'rate_contracts', 'maintenance_costs']) {
      await db.collection(c).createIndex({ project_id: 1 }, { name: 'by_project' });
    }
    for (const c of ['expenses', 'dept_expenses', 'ca_expenses', 'dev_expenses']) {
      await db.collection(c).createIndex({ project_id: 1, exp_date: 1 }, { name: 'by_project_date' });
    }
    await db.collection('attendance').createIndex({ project_id: 1, att_date: 1 }, { name: 'by_project_date' });
    await db.collection('vendor_bills').createIndex({ bill_date: 1 }, { name: 'by_date' });
    await db.collection('documents').createIndex({ ref_type: 1, ref_id: 1 }, { name: 'by_ref' });
    await db.collection('document_files').createIndex({ doc_id: 1 }, { name: 'by_doc' });
  })();
  return { db, client, ready };
}

async function handle(): Promise<Handle> {
  if (!g.__bpMongo) {
    // Cache the connection promise; if connecting fails (wrong URI, network), clear it so the next request retries.
    g.__bpMongo = connect().catch((e) => {
      g.__bpMongo = undefined;
      throw e;
    });
  }
  const h = await g.__bpMongo;
  // Index creation only needs to finish once; do not make every cold start wait for ~35 createIndex calls.
  // (Tests use the in-memory DB, whose `ready` is already resolved.)
  if (!h.client) await h.ready;
  else h.ready.catch((e) => console.error('index setup failed:', e));
  return h;
}

async function col(name: string): Promise<Collection<Doc>> {
  return (await handle()).db.collection(name);
}

const strip = <T extends Doc>(d: T | null | undefined): T | null => {
  if (!d) return null;
  const { _id, ...rest } = d as any;
  void _id;
  return rest as T;
};

/** Atomic auto-increment id per collection. */
export async function nextId(name: string): Promise<number> {
  const c = await col('counters');
  const r: any = await c.findOneAndUpdate({ _id: name } as any, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  const doc = r && 'value' in r && !('seq' in r) ? r.value : r;
  return doc.seq as number;
}

export async function find<T = Doc>(name: string, filter: Filter = {}, opts: FindOpts = {}): Promise<T[]> {
  const c = await col(name);
  const rows = await c.find(filter, { sort: opts.sort, limit: opts.limit, projection: { _id: 0 } }).toArray();
  return rows.map((r) => strip(r)) as T[];
}

export async function findOne<T = Doc>(name: string, filter: Filter): Promise<T | null> {
  const c = await col(name);
  return strip(await c.findOne(filter, { projection: { _id: 0 } })) as T | null;
}

export const byId = <T = Doc>(name: string, id: number | null | undefined) =>
  id ? findOne<T>(name, { id: Number(id) }) : Promise.resolve(null);

export async function insert(name: string, doc: Doc): Promise<number> {
  const id = await nextId(name);
  const c = await col(name);
  await c.insertOne({ ...doc, id, created_at: doc.created_at ?? new Date().toISOString() });
  return id;
}

export async function updateOne(name: string, id: number, set: Doc, unset?: string[]) {
  const c = await col(name);
  const u: Doc = { $set: set };
  if (unset?.length) u.$unset = Object.fromEntries(unset.map((k) => [k, ''])) as any;
  return c.updateOne({ id }, u);
}

export async function updateMany(name: string, filter: Filter, set: Doc) {
  const c = await col(name);
  return c.updateMany(filter, { $set: set });
}

export async function remove(name: string, filter: Filter) {
  const c = await col(name);
  return c.deleteMany(filter);
}

export async function count(name: string, filter: Filter = {}) {
  const c = await col(name);
  return c.countDocuments(filter);
}

/** True when the error is MongoDB's "duplicate key" error (unique index hit). */
export const isDuplicate = (e: unknown) => !!e && typeof e === 'object' && (e as any).code === 11000;

/** Single-document "settings" record for the company profile. */
let _co: { at: number; v: Promise<Doc> } | null = null;
/** Cached 30s per server: every page layout reads it. Cleared on save. */
export function getCompanyDoc(): Promise<Doc> {
  if (!_co || Date.now() - _co.at > 30_000) {
    const v = loadCompanyDoc();
    v.catch(() => { _co = null; });
    _co = { at: Date.now(), v };
  }
  return _co.v;
}
async function loadCompanyDoc(): Promise<Doc> {
  const c = await col('company');
  const found = strip(await c.findOne({ id: 1 }, { projection: { _id: 0 } })) as Doc | null;
  if (found) return found;
  const d: Doc = {
    id: 1, name: 'My Construction Co.', gstin: null, pan: null, address: null, state_code: '20', phone: null, email: null,
    bank_name: null, bank_account: null, bank_ifsc: null, invoice_prefix: 'INV', terms: null,
  };
  await c.updateOne({ id: 1 }, { $setOnInsert: d }, { upsert: true });
  return d;
}

export async function saveCompanyDoc(set: Doc) {
  const c = await col('company');
  await c.updateOne({ id: 1 }, { $set: set }, { upsert: true });
  _co = null;
}

/** Cheap connectivity check for /api/health. */
export async function ping() {
  const h = await handle();
  if (h.db.command) await h.db.command({ ping: 1 });
}