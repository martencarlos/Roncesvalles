import type { QueryResultRow } from 'pg';
import type { IUser, UserRole } from '@/models/User';
import { query, validateWithDatabase, ValidationError } from '@/lib/postgres';

interface UserRow extends QueryResultRow {
  id: string;
  email: string;
  name: string;
  apartment_number: number | null;
  hashed_password: string;
  role: UserRole;
  created_at: Date;
  updated_at: Date;
}

const USER_ROLES: UserRole[] = ['user', 'admin', 'it_admin', 'conserje'];

export function mapUser(row: UserRow): IUser {
  return {
    _id: row.id,
    email: row.email,
    name: row.name,
    ...(row.apartment_number !== null ? { apartmentNumber: row.apartment_number } : {}),
    hashedPassword: row.hashed_password,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type PublicUser = Omit<IUser, 'hashedPassword'>;

export function toPublicUser(user: IUser): PublicUser {
  const { hashedPassword: _hashedPassword, ...publicUser } = user;
  void _hashedPassword;
  return publicUser;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeApartmentNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 48) {
    throw new ValidationError('Apartment number must be between 1 and 48');
  }
  return parsed;
}

export async function findUserByEmail(email: string): Promise<IUser | null> {
  const rows = await query<UserRow>(
    'SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1',
    [normalizeEmail(email)]
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUserById(id: string): Promise<IUser | null> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUserByApartmentNumber(apartmentNumber: number): Promise<IUser | null> {
  const rows = await query<UserRow>(
    "SELECT * FROM users WHERE apartment_number = $1 AND role = 'user' LIMIT 1",
    [apartmentNumber]
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUsersByIds(ids: string[]): Promise<IUser[]> {
  if (ids.length === 0) return [];
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = ANY($1::text[])', [ids]);
  return rows.map(mapUser);
}

export async function findUsersByRole(role: UserRole): Promise<IUser[]> {
  const rows = await query<UserRow>(
    'SELECT * FROM users WHERE role = $1 ORDER BY created_at ASC, id ASC',
    [role]
  );
  return rows.map(mapUser);
}

export async function listUsersWithoutPasswords(): Promise<PublicUser[]> {
  const rows = await query<UserRow>('SELECT * FROM users ORDER BY created_at ASC, id ASC');
  return rows.map((row) => toPublicUser(mapUser(row)));
}

export async function countUsers(): Promise<number> {
  const rows = await query<{ count: number }>('SELECT count(*)::int AS count FROM users');
  return rows[0].count;
}

export async function createUser(input: {
  name: string;
  email: string;
  hashedPassword: string;
  role?: UserRole;
  apartmentNumber?: number | string | null;
}): Promise<IUser> {
  const role = input.role ?? 'user';
  if (!USER_ROLES.includes(role)) throw new ValidationError('Invalid role');
  if (!input.name?.trim()) throw new ValidationError('Name is required');
  const email = normalizeEmail(input.email || '');
  if (!email) throw new ValidationError('Email is required');
  if (!input.hashedPassword) throw new ValidationError('Password is required');
  const apartmentNumber = normalizeApartmentNumber(input.apartmentNumber);
  if (role === 'user' && apartmentNumber === null) {
    throw new ValidationError('Apartment number is required for regular users');
  }

  const rows = await validateWithDatabase(() =>
    query<UserRow>(
      `INSERT INTO users (name, email, hashed_password, role, apartment_number)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.name.trim(), email, input.hashedPassword, role, apartmentNumber]
    )
  );
  return mapUser(rows[0]);
}

export interface UserUpdate {
  name?: string;
  email?: string;
  role?: UserRole;
  apartmentNumber?: number | string | null;
  hashedPassword?: string;
}

export async function updateUser(id: string, patch: UserUpdate): Promise<PublicUser | null> {
  const columns: string[] = [];
  const values: unknown[] = [];
  const add = (column: string, value: unknown) => {
    values.push(value);
    columns.push(`${column} = $${values.length}`);
  };

  if (patch.name !== undefined) {
    if (typeof patch.name !== 'string' || !patch.name.trim()) {
      throw new ValidationError('Name is required');
    }
    add('name', patch.name.trim());
  }
  if (patch.email !== undefined) {
    if (typeof patch.email !== 'string' || !patch.email.trim()) {
      throw new ValidationError('Email is required');
    }
    add('email', normalizeEmail(patch.email));
  }
  if (patch.role !== undefined) {
    if (!USER_ROLES.includes(patch.role)) throw new ValidationError('Invalid role');
    add('role', patch.role);
  }
  if (patch.apartmentNumber !== undefined) {
    add('apartment_number', normalizeApartmentNumber(patch.apartmentNumber));
  }
  if (patch.hashedPassword !== undefined) {
    if (!patch.hashedPassword) throw new ValidationError('Password is required');
    add('hashed_password', patch.hashedPassword);
  }

  if (columns.length === 0) {
    const rows = await query<UserRow>(
      'UPDATE users SET updated_at = now() WHERE id = $1 RETURNING *',
      [id]
    );
    return rows[0] ? toPublicUser(mapUser(rows[0])) : null;
  }

  values.push(id);
  const rows = await validateWithDatabase(() =>
    query<UserRow>(
      `UPDATE users SET ${columns.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    )
  );
  return rows[0] ? toPublicUser(mapUser(rows[0])) : null;
}

export async function deleteUser(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
  return rows.length > 0;
}
