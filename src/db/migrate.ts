import { MIGRATIONS } from './schema.ts';
import { transaction, type Db } from './types.ts';

export function migrate(db: Db) {
  const version = db.get<{ user_version: number }>('PRAGMA user_version')!.user_version;
  for (let v = version; v < MIGRATIONS.length; v++) {
    transaction(db, () => {
      const step = MIGRATIONS[v];
      if (typeof step === 'string') db.exec(step); else step(db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
