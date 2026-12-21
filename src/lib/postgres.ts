import { Pool, type PoolClient, type QueryResultRow } from 'pg';

const globalForPostgres = globalThis as typeof globalThis & {
  __roncesvallesPgPool?: Pool;
};

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const pgError = error as { code?: string; constraint?: string };
  return pgError.code === '23505' && (!constraint || pgError.constraint === constraint);
}

/**
 * Lazily create a small pool. Serverless instances are reused, so the pool is
 * cached on globalThis to survive Next.js hot reloads in development.
 */
export function getPool(): Pool {
  if (!globalForPostgres.__roncesvallesPgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not configured');
    }

    const pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', (error) => {
      console.error('Unexpected PostgreSQL pool error:', error);
    });
    globalForPostgres.__roncesvallesPgPool = pool;
  }

  return globalForPostgres.__roncesvallesPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('PostgreSQL rollback failed:', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

export function validateWithDatabase<T>(work: () => Promise<T>): Promise<T> {
  return work().catch((error: unknown) => {
    if (error instanceof ValidationError) throw error;
    if (error && typeof error === 'object' && 'code' in error) {
      const pgError = error as { code?: string; message?: string; detail?: string };
      if (pgError.code === '23514' || pgError.code === '22P02' || pgError.code === '23503') {
        throw new ValidationError(pgError.detail || pgError.message || 'Invalid value');
      }
    }
    throw error;
  });
}
