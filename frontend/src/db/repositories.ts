/**
 * Repositories — small helpers per entity that upsert from server payloads
 * and provide local queries for the rep flow (and admins too).
 */
import { openDb } from './database';

// ---------- helpers ----------
const now = () => Date.now();

function j(v: any): string { return JSON.stringify(v ?? null); }
function p<T = any>(v: string | null | undefined, fallback: T): T {
  if (v == null) return fallback;
  try { return JSON.parse(v) as T; } catch { return fallback; }
}

async function upsertMany(
  table: string,
  cols: string[],
  rows: any[][],
): Promise<void> {
  if (!rows.length) return;
  const db = await openDb();
  const placeholders = cols.map(() => '?').join(', ');
  const stmt = await db.prepareAsync(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ` +
    `ON CONFLICT(${cols[0]}) DO UPDATE SET ` +
    cols.slice(1).map(c => `${c}=excluded.${c}`).join(', '),
  );
  try {
    for (const row of rows) {
      await stmt.executeAsync(row);
    }
  } finally {
    await stmt.finalizeAsync();
  }
}

// =========================================================================
// PRODUCTS
// =========================================================================
export const productsRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'products',
      ['id', 'sku', 'name', 'category', 'price', 'stock', 'image_url', 'description', 'catalog_ids', 'updated_at'],
      items.map(i => [i.id, i.sku, i.name, i.category, i.price, i.stock, i.image_url || null, i.description || null, j(i.catalog_ids || []), now()]),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    const rows = await db.getAllAsync<any>('SELECT * FROM products ORDER BY name');
    return rows.map(r => ({ ...r, catalog_ids: p(r.catalog_ids, []) }));
  },
};

// =========================================================================
// CATALOGS
// =========================================================================
export const catalogsRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'catalogs',
      ['id', 'name', 'channel', 'description', 'updated_at'],
      items.map(i => [i.id, i.name, i.channel, i.description || null, now()]),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    return db.getAllAsync<any>('SELECT * FROM catalogs ORDER BY name');
  },
};

// =========================================================================
// COMPANIES
// =========================================================================
export const companiesRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'companies',
      ['id', 'name', 'owner_name', 'contact_phone', 'headquarters', 'logo_url', 'updated_at'],
      items.map(i => [i.id, i.name, i.owner_name, i.contact_phone, i.headquarters, i.logo_url || null, now()]),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    return db.getAllAsync<any>('SELECT * FROM companies ORDER BY name');
  },
};

// =========================================================================
// OUTLETS
// =========================================================================
export const outletsRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'outlets',
      ['id', 'name', 'owner_name', 'phone', 'address', 'latitude', 'longitude', 'channel', 'catalog_ids', 'company_id', 'planogram_ids', 'questionnaire_ids', 'updated_at'],
      items.map(i => [
        i.id, i.name, i.owner_name, i.phone, i.address, i.latitude, i.longitude, i.channel,
        j(i.catalog_ids || []), i.company_id || null, j(i.planogram_ids || []), j(i.questionnaire_ids || []), now(),
      ]),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    const rows = await db.getAllAsync<any>('SELECT * FROM outlets ORDER BY name');
    return rows.map(r => ({
      ...r,
      catalog_ids: p(r.catalog_ids, []),
      planogram_ids: p(r.planogram_ids, []),
      questionnaire_ids: p(r.questionnaire_ids, []),
    }));
  },
  async withCompanies(): Promise<any[]> {
    // Reconstruct the /companies/with-stores shape from local data.
    const [companies, outlets] = await Promise.all([companiesRepo.list(), outletsRepo.list()]);
    return companies.map((c: any) => {
      const stores = outlets.filter((o: any) => o.company_id === c.id);
      return { ...c, stores, store_count: stores.length };
    });
  },
};

// =========================================================================
// PLANOGRAMS
// =========================================================================
export const planogramsRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'planograms',
      ['id', 'name', 'category', 'image_url', 'description', 'updated_at'],
      items.map(i => [i.id, i.name, i.category, i.image_url, i.description || null, now()]),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    return db.getAllAsync<any>('SELECT * FROM planograms ORDER BY category, name');
  },
  async listForOutlet(outletId: string): Promise<any[]> {
    const db = await openDb();
    const outlet = await db.getFirstAsync<any>('SELECT planogram_ids FROM outlets WHERE id = ?', outletId);
    const ids = p<string[]>(outlet?.planogram_ids, []);
    if (!ids.length) return [];
    const placeholders = ids.map(() => '?').join(',');
    return db.getAllAsync<any>(`SELECT * FROM planograms WHERE id IN (${placeholders})`, ...ids);
  },
};

// =========================================================================
// QUESTIONNAIRES
// =========================================================================
export const questionnairesRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'questionnaires',
      ['id', 'name', 'description', 'questions', 'updated_at'],
      items.map(i => [i.id, i.name, i.description || null, j(i.questions || []), now()]),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    const rows = await db.getAllAsync<any>('SELECT * FROM questionnaires ORDER BY name');
    return rows.map(r => ({ ...r, questions: p(r.questions, []) }));
  },
  async listForOutlet(outletId: string): Promise<any[]> {
    const db = await openDb();
    const outlet = await db.getFirstAsync<any>('SELECT questionnaire_ids FROM outlets WHERE id = ?', outletId);
    const ids = p<string[]>(outlet?.questionnaire_ids, []);
    if (!ids.length) return [];
    const placeholders = ids.map(() => '?').join(',');
    const rows = await db.getAllAsync<any>(`SELECT * FROM questionnaires WHERE id IN (${placeholders})`, ...ids);
    return rows.map(r => ({ ...r, questions: p(r.questions, []) }));
  },
};

// =========================================================================
// BEAT PLAN (today, by company) — cached as one blob per company per user
// =========================================================================
export const beatPlanRepo = {
  async upsertToday(userId: string, date: string, payload: any[]) {
    const db = await openDb();
    await db.runAsync('DELETE FROM beat_plans WHERE user_id = ? AND date = ?', userId, date);
    for (const c of payload) {
      await db.runAsync(
        'INSERT INTO beat_plans (user_id, date, company_id, payload) VALUES (?, ?, ?, ?)',
        userId, date, c.id, j(c),
      );
    }
  },
  async listToday(userId: string, date: string): Promise<any[]> {
    const db = await openDb();
    const rows = await db.getAllAsync<any>(
      'SELECT payload FROM beat_plans WHERE user_id = ? AND date = ?', userId, date,
    );
    return rows.map(r => p(r.payload, {}));
  },
};

// =========================================================================
// ORDERS (cached)
// =========================================================================
export const ordersRepo = {
  async upsertMany(items: any[]) {
    await upsertMany(
      'orders',
      ['id', 'outlet_id', 'outlet_name', 'sales_rep_id', 'sales_rep_name', 'items', 'total', 'status', 'created_at', 'source'],
      items.map(i => [i.id, i.outlet_id, i.outlet_name, i.sales_rep_id, i.sales_rep_name, j(i.items || []), i.total, i.status, i.created_at, 'server']),
    );
  },
  async list(): Promise<any[]> {
    const db = await openDb();
    const rows = await db.getAllAsync<any>('SELECT * FROM orders ORDER BY created_at DESC');
    return rows.map(r => ({ ...r, items: p(r.items, []) }));
  },
};

// =========================================================================
// OUTBOX (Phase B scaffolding)
// =========================================================================
export const outboxRepo = {
  async enqueue(kind: string, payload: any, photoUri?: string): Promise<number> {
    const db = await openDb();
    const res = await db.runAsync(
      'INSERT INTO outbox (kind, payload, photo_uri, created_at) VALUES (?, ?, ?, ?)',
      kind, j(payload), photoUri || null, now(),
    );
    return res.lastInsertRowId as number;
  },
  async pendingCount(): Promise<number> {
    const db = await openDb();
    const row = await db.getFirstAsync<any>(`SELECT COUNT(*) AS c FROM outbox WHERE status IN ('pending','failed')`);
    return row?.c ?? 0;
  },
  async listPending(): Promise<any[]> {
    const db = await openDb();
    const rows = await db.getAllAsync<any>(`SELECT * FROM outbox WHERE status IN ('pending','failed') ORDER BY id`);
    return rows.map(r => ({ ...r, payload: p(r.payload, {}) }));
  },
};
