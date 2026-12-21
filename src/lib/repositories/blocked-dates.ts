import type { QueryResultRow } from 'pg';
import type { BlockedMealType, IBlockedDate, JuntaReason } from '@/models/BlockedDate';
import { query, validateWithDatabase } from '@/lib/postgres';

interface BlockedDateRow extends QueryResultRow {
  id: string;
  date: Date;
  meal_type: BlockedMealType;
  reason: JuntaReason;
  preparar_fuego: boolean;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

function mapBlockedDate(row: BlockedDateRow): IBlockedDate {
  return {
    _id: row.id,
    date: row.date,
    mealType: row.meal_type,
    reason: row.reason,
    prepararFuego: row.preparar_fuego,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listBlockedDates(range?: { start?: Date; end?: Date }): Promise<IBlockedDate[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (range?.start) {
    values.push(range.start);
    conditions.push(`date >= $${values.length}`);
  }
  if (range?.end) {
    values.push(range.end);
    conditions.push(`date <= $${values.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<BlockedDateRow>(
    `SELECT * FROM blocked_dates ${where} ORDER BY date ASC, id ASC`,
    values
  );
  return rows.map(mapBlockedDate);
}

export async function findBlockingDate(
  startOfDay: Date,
  endOfDay: Date,
  mealType: BlockedMealType
): Promise<IBlockedDate | null> {
  const rows = await query<BlockedDateRow>(
    `SELECT * FROM blocked_dates
     WHERE date >= $1 AND date <= $2 AND meal_type IN ($3, 'both')
     ORDER BY date ASC, id ASC
     LIMIT 1`,
    [startOfDay, endOfDay, mealType]
  );
  return rows[0] ? mapBlockedDate(rows[0]) : null;
}

export async function findBlockedDateById(id: string): Promise<IBlockedDate | null> {
  const rows = await query<BlockedDateRow>('SELECT * FROM blocked_dates WHERE id = $1', [id]);
  return rows[0] ? mapBlockedDate(rows[0]) : null;
}

export async function findConflictingBlockedDate(
  startOfDay: Date,
  endOfDay: Date,
  mealType: BlockedMealType
): Promise<IBlockedDate | null> {
  const mealTypes: BlockedMealType[] =
    mealType === 'both' ? ['lunch', 'dinner', 'both'] : [mealType, 'both'];
  const rows = await query<BlockedDateRow>(
    `SELECT * FROM blocked_dates
     WHERE date >= $1 AND date <= $2 AND meal_type = ANY($3::text[])
     ORDER BY date ASC, id ASC
     LIMIT 1`,
    [startOfDay, endOfDay, mealTypes]
  );
  return rows[0] ? mapBlockedDate(rows[0]) : null;
}

export async function createBlockedDate(input: {
  date: Date;
  mealType: BlockedMealType;
  reason: JuntaReason;
  prepararFuego: boolean;
  createdBy: string;
}): Promise<IBlockedDate> {
  const rows = await validateWithDatabase(() =>
    query<BlockedDateRow>(
      `INSERT INTO blocked_dates (date, meal_type, reason, preparar_fuego, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.date, input.mealType, input.reason, input.prepararFuego, input.createdBy]
    )
  );
  return mapBlockedDate(rows[0]);
}

export async function deleteBlockedDate(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    'DELETE FROM blocked_dates WHERE id = $1 RETURNING id',
    [id]
  );
  return rows.length > 0;
}
