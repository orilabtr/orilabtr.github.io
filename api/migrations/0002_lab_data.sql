-- Laboratuvarın fiyat listesi, cari / tahsilat, hekim bilgileri ve ayarları (tek JSON belge)
CREATE TABLE lab_data (
  labId TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
