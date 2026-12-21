import type { QueryResultRow } from 'pg';
import type { INotificationLog } from '@/models/NotificationLog';
import { query } from '@/lib/postgres';

interface NotificationLogRow extends QueryResultRow {
  id: string;
  title: string;
  body: string;
  tag: string | null;
  sent_at: Date;
}

function mapNotificationLog(row: NotificationLogRow): INotificationLog {
  return {
    _id: row.id,
    title: row.title,
    body: row.body,
    ...(row.tag !== null ? { tag: row.tag } : {}),
    sentAt: row.sent_at,
  };
}

export async function createNotificationLog(input: {
  title: string;
  body: string;
  tag?: string;
  sentAt?: Date;
}): Promise<INotificationLog> {
  const rows = await query<NotificationLogRow>(
    `INSERT INTO notification_logs (title, body, tag, sent_at)
     VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()))
     RETURNING *`,
    [input.title, input.body, input.tag ?? null, input.sentAt ?? null]
  );
  return mapNotificationLog(rows[0]);
}

export async function listNotificationLogs(
  limit: number,
  offset: number
): Promise<INotificationLog[]> {
  const rows = await query<NotificationLogRow>(
    `SELECT * FROM notification_logs
     ORDER BY sent_at DESC, id DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return rows.map(mapNotificationLog);
}

export async function countNotificationLogs(): Promise<number> {
  const rows = await query<{ count: number }>(
    'SELECT count(*)::int AS count FROM notification_logs'
  );
  return rows[0].count;
}
