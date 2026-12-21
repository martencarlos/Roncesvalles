import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCommunityDayKey,
  isBookingDayInPast,
  isStaffRole,
} from '../src/lib/booking-policy.ts';

test('only staff roles can book for other apartments and in the past', () => {
  for (const role of ['admin', 'it_admin', 'conserje']) {
    assert.equal(isStaffRole(role), true, role);
  }
  for (const role of ['user', '', null, undefined, 'unknown']) {
    assert.equal(isStaffRole(role), false, String(role));
  }
});

test('winter: today in Madrid is not past even when it is still yesterday in UTC', () => {
  // 00:30 on 22 Dec in Madrid is 23:30 UTC on 21 Dec.
  const now = new Date('2026-12-21T23:30:00.000Z');
  assert.equal(getCommunityDayKey(now), '2026-12-22');

  const earlierToday = new Date('2026-12-21T23:10:00.000Z');
  const lastNight = new Date('2026-12-21T22:30:00.000Z');

  assert.equal(getCommunityDayKey(earlierToday), '2026-12-22');
  assert.equal(isBookingDayInPast(earlierToday, now), false);
  assert.equal(getCommunityDayKey(lastNight), '2026-12-21');
  assert.equal(isBookingDayInPast(lastNight, now), true);
});

test('summer (DST): calendar days follow Europe/Madrid, not UTC', () => {
  // 00:30 on 16 Jul in Madrid is 22:30 UTC on 15 Jul.
  const now = new Date('2026-07-15T22:30:00.000Z');
  assert.equal(getCommunityDayKey(now), '2026-07-16');

  const earlierToday = new Date('2026-07-15T22:15:00.000Z');
  const yesterday = new Date('2026-07-15T21:30:00.000Z');

  assert.equal(isBookingDayInPast(earlierToday, now), false);
  assert.equal(isBookingDayInPast(yesterday, now), true);
});

test('a booking for later today is not in the past and tomorrow is not either', () => {
  const now = new Date('2026-12-21T12:00:00.000Z'); // 13:00 in Madrid
  assert.equal(isBookingDayInPast(new Date('2026-12-21T23:00:00.000Z'), now), false);
  // 23:59 on 20 Dec in Madrid (UTC+1).
  assert.equal(isBookingDayInPast(new Date('2026-12-20T22:59:00.000Z'), now), true);
  // 00:00 on 21 Dec in Madrid is already today.
  assert.equal(isBookingDayInPast(new Date('2026-12-20T23:00:00.000Z'), now), false);
  assert.equal(isBookingDayInPast(new Date('2026-12-22T23:00:00.000Z'), now), false);
});
