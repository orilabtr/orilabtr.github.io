-- İş dosyaları (tarama, fotoğraf): parçalara bölünmüş ham veri
CREATE TABLE IF NOT EXISTS file_chunks (
  key TEXT NOT NULL,
  idx INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (key, idx)
);
CREATE TABLE IF NOT EXISTS file_meta (
  key TEXT PRIMARY KEY,
  size INTEGER NOT NULL,
  stored INTEGER NOT NULL,
  gzip INTEGER NOT NULL DEFAULT 0,
  chunks INTEGER NOT NULL,
  createdAt TEXT NOT NULL
);
