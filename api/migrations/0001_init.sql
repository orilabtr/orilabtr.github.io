-- Orilab ortak veritabanı: laboratuvar, klinik hesapları, işler ve bildirimler
CREATE TABLE orgs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  orgId TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  labId TEXT NOT NULL,
  clinicOrgId TEXT,
  legacyKey TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  data TEXT NOT NULL
);
CREATE INDEX jobs_lab ON jobs (labId);
CREATE INDEX jobs_clinic ON jobs (clinicOrgId);
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  orgId TEXT NOT NULL,
  jobId INTEGER,
  text TEXT NOT NULL,
  at TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX notifications_org ON notifications (orgId, at);
CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  expiresAt TEXT NOT NULL
);
CREATE TABLE login_attempts (
  email TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  lockedUntil TEXT
);
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
INSERT INTO meta (key, value) VALUES ('revision', 1);
