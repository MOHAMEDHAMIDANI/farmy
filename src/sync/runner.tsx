import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../store';
import { connected, readStatus, syncNow } from './engine';
import { pending } from './push';

/** Syncs when the app opens, when the connection returns, and shortly after each change. */
export function SyncRunner() {
  const { db, farm, version } = useApp();
  const started = useRef(false);
  const attempt = useRef(() => {});
  useEffect(() => {
    attempt.current = () => {
      if (!farm || !connected(db)) return;
      void getNetworkStateAsync().then((n) => { if (n.isConnected && n.isInternetReachable !== false) return syncNow(db, farm); }).catch(() => {}); // shown by the status line
    };
  }, [db, farm]);
  useEffect(() => {
    const net = addNetworkStateListener((n) => { if (n.isConnected && n.isInternetReachable !== false) attempt.current(); });
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') attempt.current(); });
    return () => { net.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    readStatus(db);
    if (started.current && !pending(db)) return;
    const timer = setTimeout(() => { started.current = true; attempt.current(); }, started.current ? 4000 : 500);
    return () => clearTimeout(timer);
  }, [db, version]);
  return null;
}
