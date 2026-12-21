-- Roncesvalles PostgreSQL schema for Neon.
-- Run with: DATABASE_URL=... node scripts/db/apply-schema.mjs
-- The script is idempotent so it is safe to re-apply to a branch.

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  email text NOT NULL,
  name text NOT NULL,
  apartment_number integer,
  hashed_password text NOT NULL,
  role text NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_role_check CHECK (role IN ('user', 'admin', 'it_admin', 'conserje')),
  CONSTRAINT users_apartment_range_check CHECK (apartment_number IS NULL OR apartment_number BETWEEN 1 AND 48),
  CONSTRAINT users_apartment_required_check CHECK (role <> 'user' OR apartment_number IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique ON users (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS users_apartment_active_unique
  ON users (apartment_number) WHERE role = 'user' AND apartment_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS bookings (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  apartment_number integer NOT NULL,
  date timestamptz NOT NULL,
  slot_date date GENERATED ALWAYS AS (((date AT TIME ZONE 'UTC'))::date) STORED,
  meal_type text NOT NULL,
  number_of_people integer NOT NULL,
  tables integer[] NOT NULL,
  preparar_fuego boolean NOT NULL DEFAULT false,
  reserva_horno boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending',
  internal_notes text NOT NULL DEFAULT '',
  user_id text NOT NULL,
  no_cleaning_service boolean NOT NULL DEFAULT false,
  cleaning_hours double precision,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Historical MongoDB documents contained three fields that are no longer in
  -- the Mongoose schema. Keep them losslessly without exposing them to the app.
  legacy_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT bookings_apartment_range_check CHECK (apartment_number BETWEEN 1 AND 48),
  CONSTRAINT bookings_meal_type_check CHECK (meal_type IN ('lunch', 'dinner')),
  CONSTRAINT bookings_number_of_people_check CHECK (number_of_people >= 1),
  CONSTRAINT bookings_tables_length_check CHECK (cardinality(tables) BETWEEN 1 AND 6),
  -- 'confirmed' is a legacy status present in production data; the current UI
  -- only treats pending/completed/cancelled specially.
  CONSTRAINT bookings_status_check CHECK (status IN ('pending', 'completed', 'cancelled', 'confirmed')),
  CONSTRAINT bookings_cleaning_hours_check CHECK (cleaning_hours IS NULL OR cleaning_hours >= 0)
);

CREATE INDEX IF NOT EXISTS bookings_date_meal_idx ON bookings (date, meal_type);
CREATE INDEX IF NOT EXISTS bookings_slot_date_meal_idx ON bookings (slot_date, meal_type);
CREATE INDEX IF NOT EXISTS bookings_apartment_idx ON bookings (apartment_number);
CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id);
CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings (status);

-- MongoDB's unique multikey index on (date, mealType, tables) was missing in
-- production. Enforce the intended invariant (and oven exclusivity) at the
-- database boundary, using the UTC calendar day just like the API queries.
CREATE OR REPLACE FUNCTION validate_booking_slot() RETURNS trigger AS $$
DECLARE
  total_tables integer;
  distinct_tables integer;
  bad_tables integer;
  booking_day date := (NEW.date AT TIME ZONE 'UTC')::date;
BEGIN
  SELECT count(*), count(DISTINCT t), count(*) FILTER (WHERE t IS NULL OR t < 1 OR t > 6)
    INTO total_tables, distinct_tables, bad_tables
    FROM unnest(NEW.tables) AS t;

  IF total_tables = 0 OR total_tables <> distinct_tables OR bad_tables > 0 THEN
    RAISE EXCEPTION 'Selected tables must be between 1 and 6 and not duplicated'
      USING ERRCODE = '23514', CONSTRAINT = 'bookings_tables_check';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(booking_day::text || '|' || NEW.meal_type, 0));

  IF EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.id <> NEW.id
      AND b.slot_date = booking_day
      AND b.meal_type = NEW.meal_type
      AND b.tables && NEW.tables
  ) THEN
    RAISE EXCEPTION 'One or more selected tables are already booked for this slot'
      USING ERRCODE = '23505', CONSTRAINT = 'bookings_slot_table_unique';
  END IF;

  IF NEW.reserva_horno AND EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.id <> NEW.id
      AND b.slot_date = booking_day
      AND b.meal_type = NEW.meal_type
      AND b.reserva_horno
  ) THEN
    RAISE EXCEPTION 'The oven is already booked for this slot'
      USING ERRCODE = '23505', CONSTRAINT = 'bookings_slot_oven_unique';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bookings_validate_slot_trigger ON bookings;
CREATE TRIGGER bookings_validate_slot_trigger
  BEFORE INSERT OR UPDATE OF date, meal_type, tables, reserva_horno ON bookings
  FOR EACH ROW EXECUTE FUNCTION validate_booking_slot();

CREATE TABLE IF NOT EXISTS blocked_dates (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  date timestamptz NOT NULL,
  meal_type text NOT NULL,
  reason text NOT NULL,
  preparar_fuego boolean NOT NULL DEFAULT false,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blocked_dates_meal_type_check CHECK (meal_type IN ('lunch', 'dinner', 'both')),
  CONSTRAINT blocked_dates_reason_check CHECK (reason IN ('Junta general ordinaria', 'Junta general extraordinaria'))
);

CREATE INDEX IF NOT EXISTS blocked_dates_date_meal_idx ON blocked_dates (date, meal_type);

CREATE TABLE IF NOT EXISTS activity_logs (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  action text NOT NULL,
  apartment_number integer,
  user_id text NOT NULL,
  target_user_id text,
  details text NOT NULL,
  timestamp timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activity_logs_action_check CHECK (action IN ('create', 'update', 'delete', 'confirm', 'user_create', 'user_update', 'user_delete'))
);

CREATE INDEX IF NOT EXISTS activity_logs_timestamp_idx ON activity_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS activity_logs_apartment_idx ON activity_logs (apartment_number);
CREATE INDEX IF NOT EXISTS activity_logs_user_idx ON activity_logs (user_id);
CREATE INDEX IF NOT EXISTS activity_logs_action_idx ON activity_logs (action);
CREATE INDEX IF NOT EXISTS activity_logs_target_user_idx ON activity_logs (target_user_id);

CREATE TABLE IF NOT EXISTS feedbacks (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name text NOT NULL,
  apartment_number integer,
  email text NOT NULL,
  type text NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feedbacks_type_check CHECK (type IN ('bug', 'feature', 'question', 'other')),
  CONSTRAINT feedbacks_status_check CHECK (status IN ('new', 'in-progress', 'resolved')),
  CONSTRAINT feedbacks_apartment_range_check CHECK (apartment_number IS NULL OR apartment_number BETWEEN 1 AND 48)
);

CREATE INDEX IF NOT EXISTS feedbacks_created_idx ON feedbacks (created_at DESC);
CREATE INDEX IF NOT EXISTS feedbacks_status_idx ON feedbacks (status);
CREATE INDEX IF NOT EXISTS feedbacks_type_idx ON feedbacks (type);
CREATE INDEX IF NOT EXISTS feedbacks_user_idx ON feedbacks (user_id);

CREATE TABLE IF NOT EXISTS login_events (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL,
  timestamp timestamptz NOT NULL DEFAULT now(),
  ip_address text NOT NULL,
  user_agent text NOT NULL,
  browser text NOT NULL,
  device_type text NOT NULL,
  location text NOT NULL DEFAULT 'Unknown',
  success boolean NOT NULL,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT login_events_device_type_check CHECK (device_type IN ('desktop', 'mobile', 'tablet'))
);

CREATE INDEX IF NOT EXISTS login_events_user_idx ON login_events (user_id);
CREATE INDEX IF NOT EXISTS login_events_timestamp_idx ON login_events (timestamp DESC);
CREATE INDEX IF NOT EXISTS login_events_success_idx ON login_events (success);
CREATE INDEX IF NOT EXISTS login_events_success_timestamp_idx ON login_events (success, timestamp DESC);

CREATE TABLE IF NOT EXISTS notification_logs (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title text NOT NULL,
  body text NOT NULL,
  tag text,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_logs_sent_at_idx ON notification_logs (sent_at DESC);

CREATE TABLE IF NOT EXISTS password_resets (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL,
  token text NOT NULL,
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT password_resets_status_check CHECK (status IN ('pending', 'completed', 'expired'))
);

CREATE INDEX IF NOT EXISTS password_resets_expires_idx ON password_resets (expires_at);
CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS password_resets_pending_user_unique
  ON password_resets (user_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id text NOT NULL,
  endpoint text NOT NULL,
  keys jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_unique UNIQUE (endpoint),
  CONSTRAINT push_subscriptions_keys_check CHECK (
    jsonb_typeof(keys) = 'object'
    AND keys ? 'p256dh'
    AND keys ? 'auth'
  )
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions (user_id);

-- Keep updatedAt behaviour that Mongoose timestamps provided.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'bookings', 'blocked_dates', 'feedbacks',
    'login_events', 'password_resets', 'push_subscriptions'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', table_name || '_set_updated_at', table_name);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      table_name || '_set_updated_at', table_name
    );
  END LOOP;
END;
$$;
