-- Anlık bildirim (web push) abonelikleri: her cihaz/tarayıcı bir satır
CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  orgId TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
CREATE INDEX push_subs_org ON push_subs(orgId);
