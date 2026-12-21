import type { QueryResultRow } from 'pg';
import type { IPasswordReset, PasswordResetStatus } from '@/models/PasswordReset';
import { query, validateWithDatabase } from '@/lib/postgres';

interface PasswordResetRow extends QueryResultRow {
  id: string;
  user_id: string;
  token: string;
  expires_at: Date;
  status: PasswordResetStatus;
  created_at: Date;
  updated_at: Date;
}

export interface PasswordResetRecord extends IPasswordReset {
  _id: string;
}

function mapPasswordReset(row: PasswordResetRow): PasswordResetRecord {
  return {
    _id: row.id,
    userId: row.user_id,
    token: row.token,
    expiresAt: row.expires_at,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function upsertPendingPasswordReset(
  userId: string,
  hashedToken: string,
  expiresAt: Date
): Promise<PasswordResetRecord> {
  const rows = await validateWithDatabase(() =>
    query<PasswordResetRow>(
      `INSERT INTO password_resets (user_id, token, expires_at, status)
       VALUES ($1, $2, $3, 'pending')
       ON CONFLICT (user_id) WHERE status = 'pending'
       DO UPDATE SET token = EXCLUDED.token, expires_at = EXCLUDED.expires_at
       RETURNING *`,
      [userId, hashedToken, expiresAt]
    )
  );
  return mapPasswordReset(rows[0]);
}

export async function findValidPasswordReset(
  userId: string,
  hashedToken: string,
  now = new Date()
): Promise<PasswordResetRecord | null> {
  const rows = await query<PasswordResetRow>(
    `SELECT * FROM password_resets
     WHERE user_id = $1 AND token = $2 AND status = 'pending' AND expires_at > $3
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, hashedToken, now]
  );
  return rows[0] ? mapPasswordReset(rows[0]) : null;
}

export async function completePasswordReset(id: string): Promise<PasswordResetRecord | null> {
  const rows = await validateWithDatabase(() =>
    query<PasswordResetRow>(
      `UPDATE password_resets SET status = 'completed' WHERE id = $1 RETURNING *`,
      [id]
    )
  );
  return rows[0] ? mapPasswordReset(rows[0]) : null;
}

/** Mirrors the old MongoDB TTL index: remove rows 30 days after expiry. */
export async function purgeExpiredPasswordResets(cutoff: Date): Promise<number> {
  const rows = await query<{ id: string }>(
    'DELETE FROM password_resets WHERE expires_at < $1 RETURNING id',
    [cutoff]
  );
  return rows.length;
}
