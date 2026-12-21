import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANONICAL_BOOKING_STATUSES,
  normalizeLegacyBooking,
} from './legacy-bookings.mjs';

test('confirmed booking becomes completed and uses finalAttendees as the head count', () => {
  const legacyData = { finalAttendees: 5, notes: '', __v: 0 };
  const normalized = normalizeLegacyBooking({
    status: 'confirmed',
    numberOfPeople: 8,
    legacyData,
  });

  assert.equal(normalized.status, 'completed');
  assert.equal(normalized.numberOfPeople, 5);
  assert.equal(normalized.statusChanged, true);
  assert.equal(normalized.attendeesChanged, true);
  assert.deepEqual(normalized.legacyData, {
    finalAttendees: 5,
    notes: '',
    __v: 0,
    originalNumberOfPeople: 8,
  });
  // Input is not mutated.
  assert.deepEqual(legacyData, { finalAttendees: 5, notes: '', __v: 0 });
  assert.ok(CANONICAL_BOOKING_STATUSES.includes(normalized.status));
});

test('confirmed booking with matching finalAttendees only changes status', () => {
  const legacyData = { finalAttendees: 12, notes: '', __v: 0 };
  const normalized = normalizeLegacyBooking({
    status: 'confirmed',
    numberOfPeople: 12,
    legacyData,
  });

  assert.equal(normalized.status, 'completed');
  assert.equal(normalized.numberOfPeople, 12);
  assert.equal(normalized.attendeesChanged, false);
  assert.deepEqual(normalized.legacyData, legacyData);
});

test('confirmed booking without a valid finalAttendees value only changes status', () => {
  for (const finalAttendees of [undefined, null, 0, -1, 5.5, '5']) {
    const normalized = normalizeLegacyBooking({
      status: 'confirmed',
      numberOfPeople: 8,
      legacyData: finalAttendees === undefined ? {} : { finalAttendees },
    });

    assert.equal(normalized.status, 'completed');
    assert.equal(normalized.numberOfPeople, 8);
    assert.equal(normalized.attendeesChanged, false);
  }
});

test('already canonical bookings are never rewritten, including later attendee edits', () => {
  const legacyData = {
    finalAttendees: 5,
    originalNumberOfPeople: 8,
    notes: '',
  };
  const normalized = normalizeLegacyBooking({
    status: 'completed',
    numberOfPeople: 6,
    legacyData,
  });

  assert.equal(normalized.status, 'completed');
  assert.equal(normalized.numberOfPeople, 6);
  assert.equal(normalized.statusChanged, false);
  assert.equal(normalized.attendeesChanged, false);
  assert.equal(normalized.legacyData, legacyData);
});

test('unknown statuses are returned untouched for the caller to reject', () => {
  const normalized = normalizeLegacyBooking({
    status: 'mystery',
    numberOfPeople: 4,
    legacyData: {},
  });

  assert.equal(normalized.status, 'mystery');
  assert.equal(normalized.numberOfPeople, 4);
  assert.equal(normalized.statusChanged, false);
});
