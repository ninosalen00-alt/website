import pg from 'pg'
import { RequestError } from './validation.js'

// DDL runs once per function instance. A transaction-scoped lock serializes
// simultaneous first requests from different Vercel workers.
const schema = `
  CREATE SCHEMA IF NOT EXISTS riz;
  CREATE TABLE IF NOT EXISTS riz.users (
    id SERIAL PRIMARY KEY, username TEXT NOT NULL,
    "fullName" TEXT NOT NULL, phone TEXT NOT NULL, salt BYTEA NOT NULL, "passwordHash" BYTEA NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS username_unique ON riz.users (lower(username));
  CREATE TABLE IF NOT EXISTS riz.sessions (
    digest TEXT PRIMARY KEY, role TEXT NOT NULL, "userId" INTEGER REFERENCES riz.users(id) ON DELETE CASCADE,
    "expiresAt" BIGINT NOT NULL,
    CHECK ((role = 'admin' AND "userId" IS NULL) OR (role = 'client' AND "userId" IS NOT NULL))
  );
  CREATE INDEX IF NOT EXISTS by_expiration ON riz.sessions ("expiresAt");
  CREATE TABLE IF NOT EXISTS riz.limits (
    scope TEXT PRIMARY KEY, attempts INTEGER NOT NULL, "expiresAt" BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS riz.bookings (
    id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL REFERENCES riz.users(id),
    reference TEXT NOT NULL UNIQUE, "createdAt" TEXT NOT NULL, service TEXT NOT NULL,
    "packageId" INTEGER, option TEXT CHECK (option IN ('Regular','Magnetic')),
    "eventType" TEXT NOT NULL, "eventDate" TEXT NOT NULL, "eventTime" TEXT NOT NULL,
    venue TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Confirmed','Completed','Cancelled')),
    "locationFee" INTEGER NOT NULL DEFAULT 0 CHECK ("locationFee" BETWEEN 0 AND 1000000),
    "adminNote" TEXT NOT NULL DEFAULT '', unread INTEGER NOT NULL DEFAULT 1 CHECK (unread IN (0,1))
  );
  ALTER TABLE riz.bookings ADD COLUMN IF NOT EXISTS "boothStart" TEXT;
  CREATE INDEX IF NOT EXISTS by_client ON riz.bookings ("userId", id DESC);
`

export function openPostgres(connectionString) {
  const pool = !connectionString
    ? null
    : new pg.Pool({
        connectionString,
        max: 3,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 10000,
        allowExitOnIdle: true,
      })
  pool?.on('error', () => console.error('Idle database connection closed'))
  let initialized
  async function createSchema() {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query("SELECT pg_advisory_xact_lock(hashtext('riz.schema.v1'))")
      await client.query(schema)
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  }
  async function ready() {
    if (!pool)
      throw new RequestError(503, 'Connect a PostgreSQL database to enable accounts and bookings.')
    initialized ??= createSchema().catch((error) => {
      initialized = undefined
      throw error
    })
    await initialized
  }

  // Only application SQL literals pass through this adapter. Values are
  // always sent separately to pg. No session-level search_path is needed.
  function prepare(sql) {
    const names = []
    const statement = sql
      .replace(/\b(FROM|JOIN|INTO|UPDATE) (users|sessions|limits|bookings)\b/gi, '$1 riz.$2')
      .replace(/\?|\$(\w+)/g, (_, name) => '$' + names.push(name))
    async function query(...values) {
      await ready()
      return pool.query(statement, names[0] ? names.map((key) => values[0][key]) : values)
    }
    return {
      async get(...args) {
        return (await query(...args)).rows[0]
      },
      async all(...args) {
        return (await query(...args)).rows
      },
      async run(...args) {
        return { changes: (await query(...args)).rowCount }
      },
    }
  }
  return { prepare, ready, close: () => pool?.end() }
}
