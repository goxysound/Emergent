/**
 * SyncService — pulls all reference data from the API into local SQLite.
 * Phase A: read-through cache only. Phase B will add outbox push.
 */
import { api } from '../api';
import {
  productsRepo, catalogsRepo, companiesRepo, outletsRepo,
  planogramsRepo, questionnairesRepo, beatPlanRepo, ordersRepo,
} from '../db/repositories';
import { setMeta } from '../db/database';

const LOG_PREFIX = '[sync]';

export type PullResult = {
  ok: boolean;
  durationMs: number;
  counts: Record<string, number>;
  errors: string[];
};

/**
 * Pull all read-only data the rep needs to operate offline.
 * Adapts to role: rep doesn't see admin-only endpoints, so we wrap each call.
 */
export async function pullAll(userId?: string): Promise<PullResult> {
  const started = Date.now();
  const counts: Record<string, number> = {};
  const errors: string[] = [];

  const run = async <T>(name: string, fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      const out = await fn();
      return out;
    } catch (e: any) {
      const msg = e?.response?.status ? `${name}: HTTP ${e.response.status}` : (e?.message || `${name}: failed`);
      // 401 means user logged out / token expired — bubble up by re-throwing
      if (e?.response?.status === 401) throw e;
      errors.push(msg);
      console.warn(LOG_PREFIX, msg);
      return undefined;
    }
  };

  // Parallel fetches — independent endpoints
  const [products, catalogs, companies, outlets, planograms, questionnaires, beatPlan, orders] = await Promise.all([
    run('products', () => api.get('/products').then(r => r.data as any[])),
    run('catalogs', () => api.get('/catalogs').then(r => r.data as any[])),
    run('companies', () => api.get('/companies').then(r => r.data as any[])),
    run('outlets', () => api.get('/outlets').then(r => r.data as any[])),
    run('planograms', () => api.get('/planograms').then(r => r.data as any[])),
    run('questionnaires', () => api.get('/questionnaires').then(r => r.data as any[])),
    run('beatPlan', () => api.get('/beat-plan/today/by-company').then(r => (r.data?.companies || []) as any[])),
    run('orders', () => api.get('/orders').then(r => r.data as any[])),
  ]);

  if (products) { await productsRepo.upsertMany(products); counts.products = products.length; }
  if (catalogs) { await catalogsRepo.upsertMany(catalogs); counts.catalogs = catalogs.length; }
  if (companies) { await companiesRepo.upsertMany(companies); counts.companies = companies.length; }
  if (outlets) { await outletsRepo.upsertMany(outlets); counts.outlets = outlets.length; }
  if (planograms) { await planogramsRepo.upsertMany(planograms); counts.planograms = planograms.length; }
  if (questionnaires) { await questionnairesRepo.upsertMany(questionnaires); counts.questionnaires = questionnaires.length; }
  if (orders) { await ordersRepo.upsertMany(orders); counts.orders = orders.length; }
  if (beatPlan && userId) {
    const today = new Date().toISOString().slice(0, 10);
    await beatPlanRepo.upsertToday(userId, today, beatPlan);
    counts.beatPlanCompanies = beatPlan.length;
  }

  const durationMs = Date.now() - started;
  await setMeta('last_sync_at', String(Date.now()));
  await setMeta('last_sync_duration_ms', String(durationMs));

  return {
    ok: errors.length === 0,
    durationMs,
    counts,
    errors,
  };
}
