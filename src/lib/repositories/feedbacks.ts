import type { QueryResultRow } from 'pg';
import type { FeedbackStatus, FeedbackType, IFeedback } from '@/models/Feedback';
import { query, validateWithDatabase } from '@/lib/postgres';

interface FeedbackRow extends QueryResultRow {
  id: string;
  name: string;
  apartment_number: number | null;
  email: string;
  type: FeedbackType;
  content: string;
  status: FeedbackStatus;
  user_id: string;
  created_at: Date;
  updated_at: Date;
}

function mapFeedback(row: FeedbackRow): IFeedback {
  return {
    _id: row.id,
    name: row.name,
    ...(row.apartment_number !== null ? { apartmentNumber: row.apartment_number } : {}),
    email: row.email,
    type: row.type,
    content: row.content,
    status: row.status,
    userId: row.user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface FeedbackFilters {
  status?: FeedbackStatus;
  type?: FeedbackType;
}

function buildWhere(filters: FeedbackFilters): { where: string; values: unknown[] } {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }
  if (filters.type) {
    values.push(filters.type);
    conditions.push(`type = $${values.length}`);
  }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', values };
}

export async function listFeedbacks(
  filters: FeedbackFilters & { limit: number; offset: number }
): Promise<IFeedback[]> {
  const { where, values } = buildWhere(filters);
  values.push(filters.limit, filters.offset);
  const rows = await query<FeedbackRow>(
    `SELECT * FROM feedbacks ${where}
     ORDER BY created_at DESC, id DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return rows.map(mapFeedback);
}

export async function countFeedbacks(filters: FeedbackFilters = {}): Promise<number> {
  const { where, values } = buildWhere(filters);
  const rows = await query<{ count: number }>(
    `SELECT count(*)::int AS count FROM feedbacks ${where}`,
    values
  );
  return rows[0].count;
}

export async function findFeedbackById(id: string): Promise<IFeedback | null> {
  const rows = await query<FeedbackRow>('SELECT * FROM feedbacks WHERE id = $1', [id]);
  return rows[0] ? mapFeedback(rows[0]) : null;
}

export async function createFeedback(input: {
  name: string;
  email: string;
  type: FeedbackType;
  content: string;
  status?: FeedbackStatus;
  userId: string;
  apartmentNumber?: number;
}): Promise<IFeedback> {
  const rows = await validateWithDatabase(() =>
    query<FeedbackRow>(
      `INSERT INTO feedbacks (name, apartment_number, email, type, content, status, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.name,
        input.apartmentNumber ?? null,
        input.email,
        input.type,
        input.content,
        input.status ?? 'new',
        input.userId,
      ]
    )
  );
  return mapFeedback(rows[0]);
}

export async function updateFeedbackStatus(
  id: string,
  status: FeedbackStatus
): Promise<IFeedback | null> {
  const rows = await validateWithDatabase(() =>
    query<FeedbackRow>('UPDATE feedbacks SET status = $1 WHERE id = $2 RETURNING *', [status, id])
  );
  return rows[0] ? mapFeedback(rows[0]) : null;
}

export async function deleteFeedback(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>('DELETE FROM feedbacks WHERE id = $1 RETURNING id', [id]);
  return rows.length > 0;
}
