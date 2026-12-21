import type { QueryResultRow } from 'pg';
import type { ActivityAction, IActivityLog } from '@/models/ActivityLog';
import { query } from '@/lib/postgres';

interface ActivityLogRow extends QueryResultRow {
  id: string;
  action: ActivityAction;
  apartment_number: number | null;
  user_id: string;
  target_user_id: string | null;
  details: string;
  timestamp: Date;
}

export function mapActivityLog(row: ActivityLogRow): IActivityLog {
  return {
    _id: row.id,
    action: row.action,
    ...(row.apartment_number !== null ? { apartmentNumber: row.apartment_number } : {}),
    userId: row.user_id,
    ...(row.target_user_id !== null ? { targetUserId: row.target_user_id } : {}),
    details: row.details,
    timestamp: row.timestamp,
  };
}

export interface ActivityLogFilters {
  apartmentNumber?: number;
  userId?: string;
  actions?: ActivityAction[];
}

function buildWhere(filters: ActivityLogFilters): { where: string; values: unknown[] } {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (filters.apartmentNumber !== undefined) {
    values.push(filters.apartmentNumber);
    conditions.push(`apartment_number = $${values.length}`);
  }
  if (filters.userId !== undefined) {
    values.push(filters.userId);
    conditions.push(`user_id = $${values.length}`);
  }
  if (filters.actions !== undefined) {
    if (filters.actions.length === 0) {
      conditions.push('false');
    } else {
      values.push(filters.actions);
      conditions.push(`action = ANY($${values.length}::text[])`);
    }
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', values };
}

export async function listActivityLogs(
  filters: ActivityLogFilters & { limit: number; offset: number }
): Promise<IActivityLog[]> {
  const { where, values } = buildWhere(filters);
  values.push(filters.limit, filters.offset);
  const rows = await query<ActivityLogRow>(
    `SELECT * FROM activity_logs ${where}
     ORDER BY timestamp DESC, id DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return rows.map(mapActivityLog);
}

export async function countActivityLogs(filters: ActivityLogFilters = {}): Promise<number> {
  const { where, values } = buildWhere(filters);
  const rows = await query<{ count: number }>(
    `SELECT count(*)::int AS count FROM activity_logs ${where}`,
    values
  );
  return rows[0].count;
}

export async function createActivityLog(input: {
  action: ActivityAction;
  apartmentNumber?: number;
  userId: string;
  targetUserId?: string;
  details: string;
  timestamp?: Date;
}): Promise<IActivityLog> {
  const rows = await query<ActivityLogRow>(
    `INSERT INTO activity_logs (action, apartment_number, user_id, target_user_id, details, timestamp)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()))
     RETURNING *`,
    [
      input.action,
      input.apartmentNumber ?? null,
      input.userId,
      input.targetUserId ?? null,
      input.details,
      input.timestamp ?? null,
    ]
  );
  return mapActivityLog(rows[0]);
}
