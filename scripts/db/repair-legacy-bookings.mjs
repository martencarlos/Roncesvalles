import { Client } from 'pg';
import {
  CANONICAL_BOOKING_STATUSES,
  normalizeLegacyBooking,
} from './legacy-bookings.mjs';

const connectionString = process.env.DATABASE_URL;
const apply = process.argv.includes('--apply');

if (!connectionString) {
  console.error('DATABASE_URL is required (use the direct Neon endpoint for writes).');
  process.exit(1);
}

const target = new URL(connectionString);
const client = new Client({ connectionString });

try {
  await client.connect();
  await client.query('BEGIN');

  const statusCounts = await client.query(
    `SELECT status, count(*)::int AS count FROM bookings GROUP BY status ORDER BY status`
  );
  const allowedBefore = new Set([...CANONICAL_BOOKING_STATUSES, 'confirmed']);
  const unexpected = statusCounts.rows.filter((row) => !allowedBefore.has(row.status));
  if (unexpected.length > 0) {
    throw new Error(
      `Unexpected booking status value(s): ${unexpected.map((row) => JSON.stringify(row.status)).join(', ')}. Refusing to modify data.`
    );
  }

  const legacyRows = (
    await client.query(
      `SELECT id, status, number_of_people, legacy_data
       FROM bookings
       WHERE status = 'confirmed'
       ORDER BY date ASC, id ASC
       FOR UPDATE`
    )
  ).rows;

  const plans = [];
  for (const row of legacyRows) {
    const normalized = normalizeLegacyBooking({
      status: row.status,
      numberOfPeople: row.number_of_people,
      legacyData: row.legacy_data ?? {},
    });
    plans.push({
      id: row.id,
      fromStatus: row.status,
      toStatus: normalized.status,
      fromNumberOfPeople: row.number_of_people,
      toNumberOfPeople: normalized.numberOfPeople,
      legacyData: normalized.legacyData,
    });
  }

  const constraintResult = await client.query(
    `SELECT pg_get_constraintdef(oid) AS definition
     FROM pg_constraint
     WHERE conrelid = 'bookings'::regclass AND conname = 'bookings_status_check'`
  );
  const constraintDefinition = constraintResult.rows[0]?.definition ?? '';
  const constraintIsCanonical =
    CANONICAL_BOOKING_STATUSES.every((status) => constraintDefinition.includes(`'${status}'`)) &&
    !constraintDefinition.includes(`'confirmed'`);

  const statusChanges = plans.length;
  const attendeeChanges = plans.filter((plan) => plan.fromNumberOfPeople !== plan.toNumberOfPeople).length;

  console.log(
    `${apply ? 'Applying' : 'Dry run for'} legacy booking repair on ${target.hostname}:`
  );
  console.log(`  confirmed bookings to complete: ${statusChanges}`);
  console.log(`  attendee counts to replace with finalAttendees: ${attendeeChanges}`);
  console.log(`  status constraint already canonical: ${constraintIsCanonical}`);
  for (const plan of plans) {
    const attendeeNote =
      plan.fromNumberOfPeople === plan.toNumberOfPeople
        ? `people=${plan.fromNumberOfPeople}`
        : `people=${plan.fromNumberOfPeople}->${plan.toNumberOfPeople}`;
    console.log(`    ${plan.id}: ${plan.fromStatus}->${plan.toStatus} ${attendeeNote}`);
  }

  if (!apply) {
    await client.query('ROLLBACK');
    console.log('Dry run only: rolled back. Re-run with --apply to write these changes.');
  } else {
    // Preserve each booking's historical updated_at value. This is a data
    // normalization, not a user edit, so the timestamp trigger is disabled
    // only for these updates and always restored inside the same transaction.
    const hasUpdatedAtTrigger =
      (
        await client.query(
          `SELECT 1 FROM pg_trigger
           WHERE tgrelid = 'bookings'::regclass
             AND tgname = 'bookings_set_updated_at'
             AND NOT tgisinternal`
        )
      ).rowCount > 0;
    if (hasUpdatedAtTrigger && plans.length > 0) {
      await client.query('ALTER TABLE bookings DISABLE TRIGGER bookings_set_updated_at');
    }
    try {
      for (const plan of plans) {
        const updated = await client.query(
          `UPDATE bookings
           SET status = $2,
               number_of_people = $3,
               legacy_data = $4::jsonb
           WHERE id = $1 AND status = 'confirmed'
           RETURNING id`,
          [
            plan.id,
            plan.toStatus,
            plan.toNumberOfPeople,
            JSON.stringify(plan.legacyData),
          ]
        );
        if (updated.rowCount !== 1) {
          throw new Error(`Booking ${plan.id} changed concurrently; rolling back.`);
        }
      }
    } finally {
      if (hasUpdatedAtTrigger && plans.length > 0) {
        await client.query('ALTER TABLE bookings ENABLE TRIGGER bookings_set_updated_at');
      }
    }

    if (!constraintIsCanonical) {
      await client.query('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check');
      await client.query(
        `ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
         CHECK (status IN ('pending', 'completed', 'cancelled'))`
      );
    }

    const afterStatuses = await client.query(
      `SELECT status, count(*)::int AS count FROM bookings GROUP BY status ORDER BY status`
    );
    const remaining = afterStatuses.rows.filter((row) => row.status === 'confirmed');
    if (remaining.length > 0) {
      throw new Error('Confirmed bookings remain after repair; rolling back.');
    }

    await client.query('COMMIT');
    console.log('Repair committed.');
    console.log(`  post-repair booking statuses: ${afterStatuses.rows.map((row) => `${row.status}=${row.count}`).join(', ')}`);
  }
} catch (error) {
  try {
    await client.query('ROLLBACK');
  } catch {
    // Connection may have failed before the transaction began.
  }
  console.error('Legacy booking repair failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
