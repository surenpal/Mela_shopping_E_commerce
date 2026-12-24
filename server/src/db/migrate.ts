// Runs every SQL file in /migrations that has not run yet, in name order.
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const folder = new URL('../../migrations/', import.meta.url);

export async function migrate(databaseUrl: string): Promise<string[]> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    // Only one migration run at a time, even if two servers start together.
    await client.query('SELECT pg_advisory_lock(727001)');
    await client.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const { rows } = await client.query<{ name: string }>('SELECT name FROM migrations');
    const done = new Set(rows.map((row) => row.name));
    const todo = (await readdir(folder)).filter((name) => name.endsWith('.sql') && !done.has(name)).sort();

    for (const name of todo) {
      // Each file runs in a transaction: it applies completely or not at all.
      await client.query('BEGIN');
      try {
        await client.query(await readFile(new URL(name, folder), 'utf8'));
        await client.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${name} failed`, { cause: error });
      }
    }
    return todo;
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  const { env } = await import('../env.ts');
  const applied = await migrate(env.DATABASE_URL);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'The database is already up to date.');
}
