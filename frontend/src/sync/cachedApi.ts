/**
 * cachedApi — cache-first GET helpers used by the rep flow.
 *
 * Strategy:
 *   1. Try the network first when online (so data stays fresh).
 *   2. Upsert the response into SQLite.
 *   3. On network/offline error → fall back to local SQLite.
 *
 * Keeps existing /api endpoints unchanged. Mutations (POST/PATCH/DELETE)
 * still go straight to `api` and will be moved through the outbox in Phase B.
 */
import { api } from '../api';
import {
  productsRepo, catalogsRepo, companiesRepo, outletsRepo,
  planogramsRepo, questionnairesRepo, beatPlanRepo, ordersRepo,
} from '../db/repositories';

function isNetworkError(e: any): boolean {
  // axios sets e.response when the server responded; absence means network/offline
  if (!e) return false;
  if (e.response) return false;
  return true;
}

async function tryNetwork<T>(fn: () => Promise<T>, onSuccess?: (data: T) => Promise<void>): Promise<{ data: T; source: 'network' | 'cache' } | null> {
  try {
    const data = await fn();
    if (onSuccess) {
      try { await onSuccess(data); } catch { /* cache write failure is non-fatal */ }
    }
    return { data, source: 'network' };
  } catch (e: any) {
    if (isNetworkError(e)) return null;
    throw e;
  }
}

export const cachedApi = {
  async products(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/products').then(r => r.data as any[]),
      async (data) => productsRepo.upsertMany(data),
    );
    if (r) return r.data;
    return productsRepo.list();
  },

  async catalogs(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/catalogs').then(r => r.data as any[]),
      async (data) => catalogsRepo.upsertMany(data),
    );
    if (r) return r.data;
    return catalogsRepo.list();
  },

  async outlets(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/outlets').then(r => r.data as any[]),
      async (data) => outletsRepo.upsertMany(data),
    );
    if (r) return r.data;
    return outletsRepo.list();
  },

  async companies(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/companies').then(r => r.data as any[]),
      async (data) => companiesRepo.upsertMany(data),
    );
    if (r) return r.data;
    return companiesRepo.list();
  },

  async companiesWithStores(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/companies/with-stores').then(r => r.data as any[]),
      async (data) => {
        // Persist parents and children so /outlets queries work too
        await companiesRepo.upsertMany(data.map((c: any) => ({
          id: c.id, name: c.name, owner_name: c.owner_name,
          contact_phone: c.contact_phone, headquarters: c.headquarters, logo_url: c.logo_url,
        })));
        const flat = data.flatMap((c: any) => (c.stores || []));
        if (flat.length) await outletsRepo.upsertMany(flat);
      },
    );
    if (r) return r.data;
    return outletsRepo.withCompanies();
  },

  async planograms(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/planograms').then(r => r.data as any[]),
      async (data) => planogramsRepo.upsertMany(data),
    );
    if (r) return r.data;
    return planogramsRepo.list();
  },

  async outletPlanograms(outletId: string): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get(`/outlets/${outletId}/planograms`).then(r => r.data as any[]),
      async (data) => planogramsRepo.upsertMany(data),
    );
    if (r) return r.data;
    return planogramsRepo.listForOutlet(outletId);
  },

  async questionnaires(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/questionnaires').then(r => r.data as any[]),
      async (data) => questionnairesRepo.upsertMany(data),
    );
    if (r) return r.data;
    return questionnairesRepo.list();
  },

  async outletQuestionnaires(outletId: string): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get(`/outlets/${outletId}/questionnaires`).then(r => r.data as any[]),
      async (data) => questionnairesRepo.upsertMany(data),
    );
    if (r) return r.data;
    return questionnairesRepo.listForOutlet(outletId);
  },

  async beatPlanToday(userId: string): Promise<any[]> {
    const today = new Date().toISOString().slice(0, 10);
    const r = await tryNetwork(
      () => api.get('/beat-plan/today/by-company').then(r => (r.data?.companies || []) as any[]),
      async (data) => beatPlanRepo.upsertToday(userId, today, data),
    );
    if (r) return r.data;
    return beatPlanRepo.listToday(userId, today);
  },

  async orders(): Promise<any[]> {
    const r = await tryNetwork(
      () => api.get('/orders').then(r => r.data as any[]),
      async (data) => ordersRepo.upsertMany(data),
    );
    if (r) return r.data;
    return ordersRepo.list();
  },
};
