CREATE TABLE IF NOT EXISTS riz_users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  fullName TEXT NOT NULL,
  phone TEXT NOT NULL,
  salt TEXT NOT NULL,
  passwordHash TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS riz_sessions (
  digest TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  userId INTEGER REFERENCES riz_users(id) ON DELETE CASCADE,
  expiresAt INTEGER NOT NULL,
  CHECK ((role = 'admin' AND userId IS NULL) OR (role = 'client' AND userId IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS riz_byExpiration ON riz_sessions(expiresAt);

CREATE TABLE IF NOT EXISTS riz_limits (
  scope TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expiresAt INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS riz_bookings (
  id INTEGER PRIMARY KEY,
  userId INTEGER NOT NULL REFERENCES riz_users(id),
  reference TEXT NOT NULL UNIQUE,
  createdAt TEXT NOT NULL,
  service TEXT NOT NULL,
  packageId INTEGER,
  option TEXT CHECK (option IN ('Regular', 'Magnetic')),
  eventType TEXT NOT NULL,
  eventDate TEXT NOT NULL,
  eventTime TEXT NOT NULL,
  boothStart TEXT,
  venue TEXT NOT NULL,
  phone TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Confirmed','Completed','Cancelled')),
  locationFee INTEGER NOT NULL DEFAULT 0 CHECK (locationFee BETWEEN 0 AND 1000000),
  adminNote TEXT NOT NULL DEFAULT '',
  unread INTEGER NOT NULL DEFAULT 1 CHECK (unread IN (0,1))
) STRICT;
CREATE INDEX IF NOT EXISTS riz_byClient ON riz_bookings(userId, id DESC);
