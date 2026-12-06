-- Günlük otomatik yedekler (ana veritabanından ayrı veritabanında tutulur)
CREATE TABLE IF NOT EXISTS backups (
  day TEXT PRIMARY KEY,
  createdAt TEXT NOT NULL,
  size INTEGER NOT NULL,
  jobs INTEGER NOT NULL,
  chunks INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS backup_chunks (
  day TEXT NOT NULL,
  idx INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (day, idx)
);
