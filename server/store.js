import { randomInt } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createRequire } from 'node:module'
import { packages, today } from '../shared/catalog.js'
import { RequestError } from './validation.js'

export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      fullName TEXT NOT NULL,
      phone TEXT NOT NULL,
      salt BLOB NOT NULL,
      passwordHash BLOB NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      userId INTEGER REFERENCES users(id) ON DELETE CASCADE,
      expiresAt INTEGER NOT NULL,
      CHECK ((role = 'admin' AND userId IS NULL) OR (role = 'client' AND userId IS NOT NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS byExpiration ON sessions(expiresAt);

    CREATE TABLE IF NOT EXISTS limits (
      scope TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL,
      expiresAt INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id),
      reference TEXT NOT NULL UNIQUE,
      createdAt TEXT NOT NULL,
      service TEXT NOT NULL,
      packageId INTEGER,
      option TEXT CHECK (option IN ('Regular', 'Magnetic')),
      eventType TEXT NOT NULL,
      eventDate TEXT NOT NULL,
      eventTime TEXT NOT NULL,
      venue TEXT NOT NULL,
      phone TEXT NOT NULL,
      notes TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Confirmed','Completed','Cancelled')),
      locationFee INTEGER NOT NULL DEFAULT 0 CHECK (locationFee BETWEEN 0 AND 1000000),
      adminNote TEXT NOT NULL DEFAULT '',
      unread INTEGER NOT NULL DEFAULT 1 CHECK (unread IN (0,1))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS byClient ON bookings(userId, id DESC);
  `)
  if (!db.prepare("PRAGMA table_info(bookings)").all().some(column => column.name === "boothStart"))
    db.exec('ALTER TABLE bookings ADD COLUMN "boothStart" TEXT')
  return db
}

// Every response, including the initial confirmation, is priced from the
// server's catalog and the persisted selection. Printing has no quoted price.
function present({ id, userId, unread, ...booking }) {
  const pkg = packages.find((item) => item.id === booking.packageId)
  const packagePrice = booking.option === 'Magnetic' ? pkg.magneticPrice : (pkg?.price ?? null)
  return {
    ...booking,
    packageName: pkg?.name ?? null,
    packagePrice,
    total: packagePrice === null ? null : packagePrice + booking.locationFee,
    unread: Boolean(unread),
  }
}

export function bookingStore(db) {
  const select = `SELECT b.*, u.username, u."fullName"
    FROM bookings b JOIN users u ON u.id = b."userId"`
  const all = db.prepare(select + ' ORDER BY b.id DESC')
  const forUser = db.prepare(select + ' WHERE b."userId" = ? ORDER BY b.id DESC')
  const one = db.prepare(select + ' WHERE b.reference = ?')
  const save = db.prepare(`
    INSERT INTO bookings ("userId", reference, "createdAt", service, "packageId", option,
      "eventType", "eventDate", "eventTime", "boothStart", venue, phone, notes)
    VALUES ($userId, $reference, $createdAt, $service, $packageId, $option,
      $eventType, $eventDate, $eventTime, $boothStart, $venue, $phone, $notes)
    ON CONFLICT (reference) DO NOTHING
  `)
  const change = db.prepare(`UPDATE bookings
    SET status = $status, "locationFee" = $locationFee, "adminNote" = $adminNote
    WHERE reference = $reference`)
  const read = db.prepare('UPDATE bookings SET unread = 0 WHERE unread = 1')

  return {
    listAll: async () => (await all.all()).map(present),
    listFor: async (userId) => (await forUser.all(userId)).map(present),
    markRead: () => read.run(),
    async add(userId, input) {
      const createdAt = new Date().toISOString()
      const year = today().slice(0, 4)
      for (let attempt = 0; attempt < 10; attempt++) {
        const code = randomInt(36 ** 4)
          .toString(36)
          .padStart(4, '0')
          .toUpperCase()
        const reference = `RIZ-${year}-${code}`
        if ((await save.run({ ...input, userId, createdAt, reference })).changes) {
          return present(await one.get(reference))
        }
      }
      throw new RequestError(503, 'Could not issue a reference. Please try again.')
    },
    async update(reference, review) {
      if (!(await change.run({ ...review, reference })).changes) {
        throw new RequestError(404, 'Booking not found.')
      }
      const row = await one.get(reference)
      return { userId: row.userId, booking: present(row) }
    },
  }
}
