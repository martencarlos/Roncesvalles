import { Client as PgClient } from 'pg';
import { MongoClient } from 'mongodb';
import { buildInsertStatements, readMongoDataset } from './migration-mapping.mjs';

const mongoUri = process.env.MONGODB_URI;
const mongoDbName = process.env.MONGODB_DB;
const databaseUrl = process.env.DATABASE_URL;
const replace = process.argv.includes('--replace');

if (!mongoUri || !mongoDbName || !databaseUrl) {
  console.error('MONGODB_URI, MONGODB_DB and DATABASE_URL are required.');
  process.exit(1);
}

const target = new URL(databaseUrl);
const mongo = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 20_000 });
const pg = new PgClient({ connectionString: databaseUrl });

async function insertRows(client, statement) {
  const { table, columns, casts, rows } = statement;
  if (rows.length === 0) return;
  const width = columns.length;
  const batchSize = Math.floor(60_000 / width);
  for (let offset = 0; offset < rows.length; offset += batchSize) {
    const batch = rows.slice(offset, offset + batchSize);
    const values = [];
    const tuples = batch.map((row) => {
      if (row.length !== width) throw new Error(`${table}: row width mismatch`);
      const placeholders = row.map((value, index) => {
        values.push(value);
        return `$${values.length}::${casts[index]}`;
      });
      return `(${placeholders.join(', ')})`;
    });
    await client.query(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${tuples.join(', ')}`,
      values
    );
  }
}

try {
  await mongo.connect();
  await pg.connect();
  const mongoDb = mongo.db(mongoDbName);
  console.log(`Reading ${mongoDbName} from MongoDB (read-only) and preparing target ${target.hostname}${target.pathname}.`);
  const dataset = await readMongoDataset(mongoDb);

  await pg.query('BEGIN');
  try {
    const counts = await pg.query(`SELECT
      (SELECT count(*) FROM users)::int +
      (SELECT count(*) FROM bookings)::int +
      (SELECT count(*) FROM blocked_dates)::int +
      (SELECT count(*) FROM activity_logs)::int +
      (SELECT count(*) FROM feedbacks)::int +
      (SELECT count(*) FROM login_events)::int +
      (SELECT count(*) FROM notification_logs)::int +
      (SELECT count(*) FROM password_resets)::int +
      (SELECT count(*) FROM push_subscriptions)::int AS total`);
    if (counts.rows[0].total > 0) {
      if (!replace) {
        throw new Error('Target already contains rows. Re-run with --replace to replace it.');
      }
      await pg.query(`TRUNCATE TABLE push_subscriptions, password_resets, notification_logs,
        login_events, feedbacks, activity_logs, blocked_dates, bookings, users`);
      console.log('Cleared existing target rows (--replace).');
    }

    for (const statement of buildInsertStatements(dataset)) {
      await insertRows(pg, statement);
    }
    await pg.query('COMMIT');
  } catch (error) {
    await pg.query('ROLLBACK');
    throw error;
  }

  for (const [key, rows] of Object.entries(dataset)) {
    console.log(`  ${key}: ${rows.length}`);
  }
  console.log('MongoDB → Neon import committed in a single transaction.');
} catch (error) {
  console.error('Migration failed:', error.message);
  if (error.detail) console.error('Detail:', error.detail);
  process.exitCode = 1;
} finally {
  await pg.end().catch(() => {});
  await mongo.close().catch(() => {});
}
