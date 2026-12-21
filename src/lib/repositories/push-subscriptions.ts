import type { QueryResultRow } from 'pg';
import type { IPushSubscription } from '@/models/PushSubscription';
import { query } from '@/lib/postgres';

interface PushSubscriptionRow extends QueryResultRow {
  id: string;
  user_id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  created_at: Date;
  updated_at: Date;
}

function mapPushSubscription(row: PushSubscriptionRow): IPushSubscription {
  return {
    _id: row.id,
    userId: row.user_id,
    endpoint: row.endpoint,
    keys: { p256dh: row.keys.p256dh, auth: row.keys.auth },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findPushSubscriptionsByUserIds(
  userIds: string[]
): Promise<IPushSubscription[]> {
  if (userIds.length === 0) return [];
  const rows = await query<PushSubscriptionRow>(
    'SELECT * FROM push_subscriptions WHERE user_id = ANY($1::text[]) ORDER BY created_at ASC, id ASC',
    [userIds]
  );
  return rows.map(mapPushSubscription);
}

export async function upsertPushSubscription(input: {
  userId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<IPushSubscription> {
  const rows = await query<PushSubscriptionRow>(
    `INSERT INTO push_subscriptions (user_id, endpoint, keys)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (endpoint)
     DO UPDATE SET user_id = EXCLUDED.user_id, keys = EXCLUDED.keys
     RETURNING *`,
    [input.userId, input.endpoint, JSON.stringify(input.keys)]
  );
  return mapPushSubscription(rows[0]);
}

export async function deletePushSubscriptionById(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    'DELETE FROM push_subscriptions WHERE id = $1 RETURNING id',
    [id]
  );
  return rows.length > 0;
}

export async function deletePushSubscriptionByEndpoint(
  endpoint: string,
  userId: string
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    'DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2 RETURNING id',
    [endpoint, userId]
  );
  return rows.length > 0;
}
