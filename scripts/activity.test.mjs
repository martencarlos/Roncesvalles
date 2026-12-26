import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTIVITY_KINDS,
  ACTIVITY_KINDS_BY_CATEGORY,
  classifyActivity,
} from '../src/lib/activity-classification.ts';
import { formatActivityDate } from '../src/lib/activity-format.ts';
import {
  buildActivityFacetsQuery,
  buildActivityWhere,
  escapeLikePattern,
} from '../src/lib/activity-query.ts';

test('activity classifier keeps bookings, accounts, feedback and blocks separate', () => {
  const cases = [
    ['create', 'Ana ha reservado para Apto. #12 las mesas 1, 2', 'booking_create', 'booking'],
    ['update', 'Ana modificó reserva Apto #12', 'booking_update', 'booking'],
    ['delete', 'Ana canceló reserva Apto #12', 'booking_delete', 'booking'],
    ['confirm', 'Reserva confirmada', 'booking_confirm', 'booking'],
    ['user_create', 'Registro de nuevo usuario: Ana', 'user_create', 'user'],
    ['user_update', 'Usuario Ana actualizó su perfil', 'user_update', 'user'],
    ['user_delete', 'Admin eliminó el usuario Ana', 'user_delete', 'user'],
    [
      'create',
      "Usuario Ana ha enviado un feedback de tipo 'bug'",
      'feedback_create',
      'feedback',
    ],
    [
      'update',
      "Admin cambió el estado del feedback #f1 de 'Nuevo' a 'Resuelto'",
      'feedback_update',
      'feedback',
    ],
    [
      'delete',
      'Admin IT Carlos eliminó feedback #f1 (Reporte de error)',
      'feedback_delete',
      'feedback',
    ],
    [
      'create',
      'Admin IT Carlos creó bloqueo de comida el 26/12/2026 por: Junta general ordinaria',
      'block_create',
      'block',
    ],
    [
      'delete',
      'Admin IT Carlos eliminó bloqueo de cena el 26/12/2026 (Junta general ordinaria)',
      'block_delete',
      'block',
    ],
  ];

  for (const [action, details, kind, category] of cases) {
    assert.deepEqual(classifyActivity(action, details), { kind, category }, details);
  }

  assert.deepEqual(classifyActivity('unexpected', 'Evento futuro'), {
    kind: 'other',
    category: 'other',
  });
});

test('every selectable kind belongs to exactly one category', () => {
  assert.equal(new Set(ACTIVITY_KINDS).size, ACTIVITY_KINDS.length);
  const grouped = Object.values(ACTIVITY_KINDS_BY_CATEGORY).flat();
  assert.deepEqual([...grouped].sort(), [...ACTIVITY_KINDS].sort());
});

test('activity dates use the community timezone for winter and summer midnight', () => {
  assert.equal(formatActivityDate(new Date('2026-12-25T23:00:00.000Z')), '26/12/2026');
  assert.equal(formatActivityDate('2026-07-14T22:00:00.000Z'), '15/07/2026');
  assert.equal(formatActivityDate('2026-12-25T00:00:00.000Z'), '25/12/2026');
});

test('search treats LIKE wildcards as literal text', () => {
  assert.equal(escapeLikePattern('100%_raro\\texto'), '100\\%\\_raro\\\\texto');
  const { where, values } = buildActivityWhere({
    search: '100%_raro',
    from: '2026-12-01',
    to: '2026-12-31',
  });
  assert.deepEqual(values, ['%100\\%\\_raro%', '2026-12-01', '2026-12-31']);
  assert.match(where, /l\.details ILIKE \$1/);
  assert.match(where, /actor\.name ILIKE \$1/);
  assert.match(where, /l\.timestamp >= \(\$2::date::timestamp AT TIME ZONE 'Europe\/Madrid'\)/);
  assert.match(where, /l\.timestamp < \(\(\$3::date \+ 1\)::timestamp AT TIME ZONE 'Europe\/Madrid'\)/);
});

test('facet queries keep search/date scope but ignore the selected category', () => {
  const built = buildActivityFacetsQuery({
    apartmentNumber: 12,
    search: 'Carlos',
    from: '2026-12-01',
    to: '2026-12-31',
    categories: ['feedback'],
    kinds: ['feedback_create'],
  });
  assert.deepEqual(built.values, [12, '%Carlos%', '2026-12-01', '2026-12-31']);
  assert.doesNotMatch(built.text, /l\.action = 'create' AND l\.details ILIKE '%feedback%'\)\s*$/);
  assert.match(built.text, /count\(\*\) FILTER \(WHERE/);
  assert.match(built.text, /AS feedback/);
});
