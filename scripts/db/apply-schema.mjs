import { readFile } from 'node:fs/promises';
import { Client } from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is required (use the direct Neon endpoint for DDL).');
  process.exit(1);
}

const target = new URL(connectionString);
const schema = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8');
const client = new Client({ connectionString });

try {
  await client.connect();
  await client.query('BEGIN');
  await client.query(schema);
  await client.query('COMMIT');
  console.log(`Applied PostgreSQL schema to ${target.hostname}${target.pathname}.`);
} catch (error) {
  try {
    await client.query('ROLLBACK');
  } catch {
    // Connection may have failed before the transaction began.
  }
  console.error('Schema application failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
