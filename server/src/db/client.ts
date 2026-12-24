import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export function connect(databaseUrl: string) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    // How close a misspelled word must be to count as a match (0 to 1).
    options: '-c pg_trgm.word_similarity_threshold=0.45',
  });
  return { pool, db: drizzle({ client: pool, schema }) };
}

export type Db = ReturnType<typeof connect>['db'];
