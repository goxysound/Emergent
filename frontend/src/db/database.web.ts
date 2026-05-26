/**
 * Web stub for database.ts — expo-sqlite is native-only.
 * All methods are no-ops; the cache-first wrappers fall back to network.
 */
export const IS_NATIVE = false;

const stubDb: any = {
  execAsync: async () => {},
  runAsync: async () => ({ lastInsertRowId: 0, changes: 0 }),
  getFirstAsync: async () => null,
  getAllAsync: async () => [],
  prepareAsync: async () => ({
    executeAsync: async () => ({ lastInsertRowId: 0, changes: 0 }),
    finalizeAsync: async () => {},
  }),
  closeAsync: async () => {},
};

export async function openDb(): Promise<any> {
  return stubDb;
}

export async function resetDb(): Promise<void> {
  /* no-op on web */
}

export async function setMeta(_key: string, _value: string): Promise<void> {
  /* no-op on web */
}

export async function getMeta(_key: string): Promise<string | null> {
  return null;
}
