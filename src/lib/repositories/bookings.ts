import type { QueryResultRow } from 'pg';
import type { BookingStatus, IBooking, MealType } from '@/models/Booking';
import { query, validateWithDatabase } from '@/lib/postgres';

interface BookingRow extends QueryResultRow {
  id: string;
  apartment_number: number;
  date: Date;
  meal_type: MealType;
  number_of_people: number;
  tables: number[];
  preparar_fuego: boolean;
  reserva_horno: boolean;
  status: BookingStatus;
  internal_notes: string;
  user_id: string;
  no_cleaning_service: boolean;
  cleaning_hours: number | null;
  created_at: Date;
  updated_at: Date;
}

export function mapBooking(row: BookingRow): IBooking {
  return {
    _id: row.id,
    apartmentNumber: row.apartment_number,
    date: row.date,
    mealType: row.meal_type,
    numberOfPeople: row.number_of_people,
    tables: row.tables,
    prepararFuego: row.preparar_fuego,
    reservaHorno: row.reserva_horno,
    status: row.status,
    internalNotes: row.internal_notes,
    userId: row.user_id,
    noCleaningService: row.no_cleaning_service,
    cleaningHours: row.cleaning_hours,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface BookingFilters {
  dateStart?: Date;
  dateEnd?: Date;
  mealType?: MealType;
  apartmentNumber?: number;
}

export async function listBookings(filters: BookingFilters = {}): Promise<IBooking[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (filters.dateStart) {
    values.push(filters.dateStart);
    conditions.push(`date >= $${values.length}`);
  }
  if (filters.dateEnd) {
    values.push(filters.dateEnd);
    conditions.push(`date <= $${values.length}`);
  }
  if (filters.mealType) {
    values.push(filters.mealType);
    conditions.push(`meal_type = $${values.length}`);
  }
  if (filters.apartmentNumber !== undefined) {
    values.push(filters.apartmentNumber);
    conditions.push(`apartment_number = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<BookingRow>(
    `SELECT * FROM bookings ${where} ORDER BY date ASC, meal_type ASC, apartment_number ASC, id ASC`,
    values
  );
  return rows.map(mapBooking);
}

export async function findBookingById(id: string): Promise<IBooking | null> {
  const rows = await query<BookingRow>('SELECT * FROM bookings WHERE id = $1', [id]);
  return rows[0] ? mapBooking(rows[0]) : null;
}

export async function findBookingsBySlot(
  startOfDay: Date,
  endOfDay: Date,
  mealType: MealType,
  excludeId?: string
): Promise<IBooking[]> {
  const values: unknown[] = [startOfDay, endOfDay, mealType];
  let exclude = '';
  if (excludeId) {
    values.push(excludeId);
    exclude = ` AND id <> $${values.length}`;
  }
  const rows = await query<BookingRow>(
    `SELECT * FROM bookings
     WHERE date >= $1 AND date <= $2 AND meal_type = $3${exclude}
     ORDER BY date ASC, id ASC`,
    values
  );
  return rows.map(mapBooking);
}

export async function completePastPendingBookings(cutoff: Date): Promise<number> {
  const rows = await query<{ id: string }>(
    `UPDATE bookings SET status = 'completed'
     WHERE status = 'pending' AND date < $1
     RETURNING id`,
    [cutoff]
  );
  return rows.length;
}

export async function listCompletedBookingsForExport(
  startDate: Date,
  endDate: Date
): Promise<IBooking[]> {
  const rows = await query<BookingRow>(
    `SELECT * FROM bookings
     WHERE date >= $1 AND date <= $2 AND status = 'completed'
     ORDER BY apartment_number ASC, date ASC, id ASC`,
    [startDate, endDate]
  );
  return rows.map(mapBooking);
}

export interface BookingInput {
  apartmentNumber: number;
  date: Date;
  mealType: MealType;
  numberOfPeople: number;
  tables: number[];
  prepararFuego: boolean;
  reservaHorno: boolean;
  status: BookingStatus;
  internalNotes?: string;
  userId: string;
  noCleaningService: boolean;
  cleaningHours?: number | null;
}

export async function createBooking(input: BookingInput): Promise<IBooking> {
  const rows = await validateWithDatabase(() =>
    query<BookingRow>(
      `INSERT INTO bookings (
         apartment_number, date, meal_type, number_of_people, tables,
         preparar_fuego, reserva_horno, status, internal_notes, user_id,
         no_cleaning_service, cleaning_hours
       )
       VALUES ($1, $2, $3, $4, $5::integer[], $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        input.apartmentNumber,
        input.date,
        input.mealType,
        input.numberOfPeople,
        input.tables,
        input.prepararFuego,
        input.reservaHorno,
        input.status,
        input.internalNotes ?? '',
        input.userId,
        input.noCleaningService,
        input.cleaningHours ?? null,
      ]
    )
  );
  return mapBooking(rows[0]);
}

export interface BookingUpdate {
  apartmentNumber?: number;
  date?: Date;
  mealType?: MealType;
  numberOfPeople?: number;
  tables?: number[];
  prepararFuego?: boolean;
  reservaHorno?: boolean;
  status?: BookingStatus;
  internalNotes?: string;
  userId?: string;
  noCleaningService?: boolean;
  cleaningHours?: number | null;
}

export async function updateBooking(id: string, patch: BookingUpdate): Promise<IBooking | null> {
  const columns: string[] = [];
  const values: unknown[] = [];
  const add = (column: string, value: unknown, cast = '') => {
    values.push(value);
    columns.push(`${column} = $${values.length}${cast}`);
  };

  if (patch.apartmentNumber !== undefined) add('apartment_number', patch.apartmentNumber);
  if (patch.date !== undefined) add('date', patch.date);
  if (patch.mealType !== undefined) add('meal_type', patch.mealType);
  if (patch.numberOfPeople !== undefined) add('number_of_people', patch.numberOfPeople);
  if (patch.tables !== undefined) add('tables', patch.tables, '::integer[]');
  if (patch.prepararFuego !== undefined) add('preparar_fuego', patch.prepararFuego);
  if (patch.reservaHorno !== undefined) add('reserva_horno', patch.reservaHorno);
  if (patch.status !== undefined) add('status', patch.status);
  if (patch.internalNotes !== undefined) add('internal_notes', patch.internalNotes);
  if (patch.userId !== undefined) add('user_id', patch.userId);
  if (patch.noCleaningService !== undefined) add('no_cleaning_service', patch.noCleaningService);
  if (patch.cleaningHours !== undefined) add('cleaning_hours', patch.cleaningHours);

  if (columns.length === 0) {
    const rows = await query<BookingRow>(
      'UPDATE bookings SET updated_at = now() WHERE id = $1 RETURNING *',
      [id]
    );
    return rows[0] ? mapBooking(rows[0]) : null;
  }

  values.push(id);
  const rows = await validateWithDatabase(() =>
    query<BookingRow>(
      `UPDATE bookings SET ${columns.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    )
  );
  return rows[0] ? mapBooking(rows[0]) : null;
}

export async function deleteBooking(id: string): Promise<boolean> {
  const rows = await query<{ id: string }>('DELETE FROM bookings WHERE id = $1 RETURNING id', [id]);
  return rows.length > 0;
}
