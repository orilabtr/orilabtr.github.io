-- Açık oturumlar: cihaz, yaklaşık konum, açılış ve son görülme; bildirim aboneliği hangi oturuma ait
ALTER TABLE sessions ADD COLUMN createdAt TEXT;
ALTER TABLE sessions ADD COLUMN lastSeen TEXT;
ALTER TABLE sessions ADD COLUMN device TEXT;
ALTER TABLE sessions ADD COLUMN place TEXT;
ALTER TABLE push_subs ADD COLUMN sessionId TEXT;
