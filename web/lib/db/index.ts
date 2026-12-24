import type { PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema.ts';

export type Db = PgliteDatabase<typeof schema>;

// Kept on globalThis so hot reloading doesn't open the local database twice.
const store = globalThis as typeof globalThis & { studyDb?: Promise<Db> };

/** The server at DATABASE_URL (Neon, once launched), otherwise a local Postgres in .data/ that needs no installing. */
export function getDb(): Promise<Db> {
  return (store.studyDb ??= open());
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const [{ drizzle }, { Pool }, { attachDatabasePool }] = await Promise.all([
      import('drizzle-orm/node-postgres'), import('pg'), import('@vercel/functions'),
    ]);
    const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 });
    pool.on('error', (error) => console.error('An idle database connection closed:', error.message)); // the pool opens another
    attachDatabasePool(pool); // Vercel closes idle connections before it pauses the function
    // Both drivers share Drizzle's query API; only the connection differs.
    return drizzle(pool, { schema }) as unknown as Db;
  }
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set.');

  const [{ PGlite }, { drizzle }, { migrate }, { mkdirSync }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
    import('node:fs'),
  ]);
  const folder = process.env.LOCAL_DB ?? '.data/postgres';
  if (!folder.startsWith('memory://')) mkdirSync(folder, { recursive: true });
  const db = drizzle(new PGlite(folder), { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return db;
}
