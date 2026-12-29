import type { TableName } from '../db/schema.ts';
import type { Row } from '../db/types.ts';

export type SyncErrorCode = 'offline' | 'auth' | 'moved' | 'newer' | 'setup' | 'damaged' | 'server';
export class SyncError extends Error {
  code: SyncErrorCode;
  constructor(code: SyncErrorCode, detail = '') { super(`${code} ${detail}`); this.code = code; }
}

export interface RemoteFarm { fileId: string; farmId: string; name: string; modified: string }
export interface Snapshot {
  farmId: string;
  farmName: string;
  deviceId: string;
  schemaVersion: number;
  /** Only the tables that changed, each in full. */
  tables: Partial<Record<TableName, Row[]>>;
  summary: string[][];
  titles: Record<string, string>;
  notice: string;
}

/**
 * Where the farm is copied to. Google Sheets today; a backend would be another class with these
 * three methods, and nothing else in the app would change.
 */
export interface SyncProvider {
  /** Sends changes. `takeOver` lets a restored phone replace the previous one; otherwise another phone's copy is refused. */
  push(snapshot: Snapshot, takeOver: boolean): Promise<void>;
  list(): Promise<RemoteFarm[]>;
  pull(farm: RemoteFarm): Promise<{ schemaVersion: number; tables: Partial<Record<TableName, Row[]>> }>;
}
