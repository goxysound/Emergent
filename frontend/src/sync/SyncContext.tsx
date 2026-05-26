/**
 * SyncContext — exposes online/offline state, sync state, and triggers.
 * Auto-syncs on login and on reconnect.
 */
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '../AuthContext';
import { pullAll } from './syncService';
import { openDb, getMeta } from '../db/database';
import { outboxRepo } from '../db/repositories';

type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';

type SyncCtx = {
  isOnline: boolean;
  status: SyncStatus;
  lastSyncAt: number | null;
  lastError: string | null;
  pendingCount: number;
  syncNow: () => Promise<void>;
  refreshPending: () => Promise<void>;
};

const Ctx = createContext<SyncCtx>({} as SyncCtx);
export const useSync = () => useContext(Ctx);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const inFlight = useRef(false);

  // Initial DB open and read last_sync_at
  useEffect(() => {
    (async () => {
      try {
        await openDb();
        const v = await getMeta('last_sync_at');
        if (v) setLastSyncAt(Number(v));
        const pc = await outboxRepo.pendingCount();
        setPendingCount(pc);
      } catch (e: any) {
        console.warn('[sync] init failed:', e?.message);
      }
    })();
  }, []);

  // Network monitor
  useEffect(() => {
    const sub = NetInfo.addEventListener(state => {
      const online = !!state.isConnected && state.isInternetReachable !== false;
      setIsOnline(prev => {
        // Auto-sync when transitioning offline → online
        if (!prev && online && user) {
          // small delay to ensure network is actually usable
          setTimeout(() => { syncNowRef.current?.(); }, 600);
        }
        return online;
      });
    });
    return () => sub();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const syncNow = useCallback(async () => {
    if (inFlight.current || !user) return;
    inFlight.current = true;
    setStatus('syncing');
    setLastError(null);
    try {
      const res = await pullAll(user.id);
      setLastSyncAt(Date.now());
      const pc = await outboxRepo.pendingCount();
      setPendingCount(pc);
      if (res.errors.length) {
        setLastError(res.errors[0]);
        setStatus('error');
      } else {
        setStatus('success');
      }
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || 'Sync failed';
      setLastError(msg);
      setStatus('error');
    } finally {
      inFlight.current = false;
    }
  }, [user]);

  // Keep a ref so the NetInfo callback can call latest syncNow
  const syncNowRef = useRef(syncNow);
  useEffect(() => { syncNowRef.current = syncNow; }, [syncNow]);

  // Auto-sync on login
  useEffect(() => {
    if (user && isOnline) {
      syncNow();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const refreshPending = useCallback(async () => {
    setPendingCount(await outboxRepo.pendingCount());
  }, []);

  return (
    <Ctx.Provider value={{ isOnline, status, lastSyncAt, lastError, pendingCount, syncNow, refreshPending }}>
      {children}
    </Ctx.Provider>
  );
}
