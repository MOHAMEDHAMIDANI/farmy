import { useSyncExternalStore } from 'react';
import { dateText, isoDate } from '../format';
import { SyncError, type SyncErrorCode } from './provider';

export type SyncStatus = { state: 'off' | 'idle' | 'busy' | 'error'; last: string | null; pending: number; error?: SyncErrorCode };
let status: SyncStatus = { state: 'off', last: null, pending: 0 };
const listeners = new Set<() => void>();
export function setStatus(next: Partial<SyncStatus>) { status = { ...status, ...next }; listeners.forEach((l) => l()); }
export const getStatus = () => status;
export const useSyncStatus = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getStatus);

type T = (k: string, v?: object) => string;
export function syncText(s: SyncStatus, t: T): string {
  if (s.state === 'off') return t('sync_off');
  if (s.state === 'busy') return t('syncing');
  if (s.state === 'error' && s.error !== 'offline') return t(`sync_err_${s.error}`);
  if (s.pending) return t('sync_waiting');
  if (!s.last) return t('sync_never');
  const d = new Date(s.last);
  return t('synced_at', { date: dateText(isoDate(d)), time: `\u2066${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}\u2069` });
}
export const errorText = (e: unknown, t: T) => t(`sync_err_${e instanceof SyncError ? e.code : 'server'}`);
