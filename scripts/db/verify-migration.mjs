import { isDeepStrictEqual } from 'node:util';
import { Client as PgClient } from 'pg';
import { MongoClient } from 'mongodb';
import {
  DATASET_KEYS,
  readMongoDataset,
  readPostgresDataset,
} from './migration-mapping.mjs';

const { MONGODB_URI: mongoUri, MONGODB_DB: mongoDbName, DATABASE_URL: databaseUrl } = process.env;
if (!mongoUri || !mongoDbName || !databaseUrl) {
  console.error('MONGODB_URI, MONGODB_DB and DATABASE_URL are required.');
  process.exit(1);
}

const mongo = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 20_000 });
const pg = new PgClient({ connectionString: databaseUrl });
let failures = 0;

try {
  await mongo.connect();
  await pg.connect();
  const source = await readMongoDataset(mongo.db(mongoDbName));
  const target = await readPostgresDataset(pg);

  for (const key of DATASET_KEYS) {
    const expected = source[key];
    const actual = target[key];
    if (expected.length !== actual.length) {
      console.error(`MISMATCH ${key}: MongoDB ${expected.length}, PostgreSQL ${actual.length}`);
      failures += 1;
      continue;
    }

    const actualById = new Map(actual.map((row) => [row.id, row]));
    let mismatches = 0;
    for (const expectedRow of expected) {
      const actualRow = actualById.get(expectedRow.id);
      if (!actualRow || !isDeepStrictEqual(expectedRow, actualRow)) {
        mismatches += 1;
        if (mismatches === 1) {
          console.error(`First mismatch in ${key} at _id=${expectedRow.id}`);
          if (!actualRow) {
            console.error('  Row is missing in PostgreSQL');
          } else {
            for (const field of Object.keys(expectedRow)) {
              if (!isDeepStrictEqual(expectedRow[field], actualRow[field])) {
                console.error(`  Field "${field}" differs (values withheld because they may contain personal data).`);
              }
            }
          }
        }
      }
    }
    if (mismatches === 0) {
      console.log(`OK ${key}: ${expected.length} rows, every field matches`);
    } else {
      console.error(`MISMATCH ${key}: ${mismatches} row(s) differ`);
      failures += mismatches;
    }
  }
} catch (error) {
  console.error('Verification failed:', error.message);
  failures += 1;
} finally {
  await pg.end().catch(() => {});
  await mongo.close().catch(() => {});
}

if (failures > 0) {
  console.error(`Migration verification FAILED (${failures} problem(s)).`);
  process.exitCode = 1;
} else {
  console.log('Migration verification PASSED: all collections/tables and fields are identical.');
}
