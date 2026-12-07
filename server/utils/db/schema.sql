-- Lomba Kampung schema — Neon Postgres version.
-- Idempotent: safe to run on fresh DB or to upgrade an existing one via `npm run db:push`.

CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  app_name TEXT NOT NULL DEFAULT 'Lomba Kampung',
  kampung_name TEXT NOT NULL DEFAULT 'Kampung Kadu Jaya',
  tahun_aktif TEXT NOT NULL DEFAULT 'HUT RI ke-81 (2026)',
  admin_password_hash TEXT NOT NULL DEFAULT '',
  updated_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::bigint
);

CREATE TABLE IF NOT EXISTS kategori (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'fa-user',
  min INTEGER NOT NULL,
  max INTEGER NOT NULL,
  urutan INTEGER NOT NULL DEFAULT 0,
  auto_age INTEGER NOT NULL DEFAULT 0,
  color_bg TEXT NOT NULL DEFAULT '#FEF3C7',
  color_text TEXT NOT NULL DEFAULT '#92400E',
  color_border TEXT NOT NULL DEFAULT '#FDE68A',
  input_mode TEXT NOT NULL DEFAULT 'button',
  created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::bigint
);

CREATE TABLE IF NOT EXISTS lomba (
  id SERIAL PRIMARY KEY,
  nama TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🏆',
  deskripsi TEXT,
  syarat TEXT NOT NULL DEFAULT '[]',
  kategori_eligible TEXT NOT NULL DEFAULT '[]',
  pj_nama TEXT NOT NULL DEFAULT 'Panitia',
  pj_kontak TEXT,
  status TEXT NOT NULL DEFAULT 'aktif',
  pendaftaran_dibuka INTEGER NOT NULL DEFAULT 1,
  urutan INTEGER NOT NULL DEFAULT 0,
  finalis_count INTEGER NOT NULL DEFAULT 5,
  fase_enabled INTEGER NOT NULL DEFAULT 0,
  phase TEXT,
  created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::bigint
);

CREATE TABLE IF NOT EXISTS lomba_kategori (
  lomba_id INTEGER NOT NULL,
  kategori_id TEXT NOT NULL,
  pj_nama TEXT NOT NULL,
  pj_kontak TEXT,
  urutan INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (lomba_id, kategori_id, urutan),
  FOREIGN KEY (lomba_id) REFERENCES lomba(id) ON DELETE CASCADE,
  FOREIGN KEY (kategori_id) REFERENCES kategori(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lomba_kategori_kat ON lomba_kategori(kategori_id);

CREATE TABLE IF NOT EXISTS lomba_jadwal (
  lomba_id INTEGER NOT NULL,
  kategori_id TEXT NOT NULL,
  tanggal BIGINT,
  jam TEXT,
  PRIMARY KEY (lomba_id, kategori_id),
  FOREIGN KEY (lomba_id) REFERENCES lomba(id) ON DELETE CASCADE,
  FOREIGN KEY (kategori_id) REFERENCES kategori(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pendaftar (
  id SERIAL PRIMARY KEY,
  nomor TEXT NOT NULL,
  nama TEXT NOT NULL,
  no_wa TEXT,
  jenis_kelamin TEXT NOT NULL,
  kategori_id TEXT NOT NULL,
  umur INTEGER NOT NULL,
  lomba_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  alasan_tolak TEXT,
  sumber TEXT NOT NULL DEFAULT 'publik',
  hadir INTEGER NOT NULL DEFAULT 0,
  juara_rank INTEGER,
  is_finalist INTEGER,
  is_semi_finalist INTEGER,
  created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::bigint,
  updated_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::bigint
);

-- Atomic per-year counter for LMB-YYYY-NNNN registration numbers (eliminates SELECT MAX race).
CREATE TABLE IF NOT EXISTS nomor_counter (
  year INTEGER PRIMARY KEY,
  last_num INTEGER NOT NULL DEFAULT 0
);

-- Distributed rate-limit buckets across serverless instances.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at BIGINT NOT NULL
);

-- Upgrade existing tables idempotently with foreign keys.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_pendaftar_lomba') THEN
    ALTER TABLE pendaftar
      ADD CONSTRAINT fk_pendaftar_lomba
      FOREIGN KEY (lomba_id) REFERENCES lomba(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_pendaftar_kategori') THEN
    ALTER TABLE pendaftar
      ADD CONSTRAINT fk_pendaftar_kategori
      FOREIGN KEY (kategori_id) REFERENCES kategori(id) ON DELETE RESTRICT;
  END IF;
END $$;

-- Seed atomic nomor_counter from existing pendaftar rows without ever moving backwards.
INSERT INTO nomor_counter (year, last_num)
SELECT
  CAST(SUBSTRING(nomor FROM 5 FOR 4) AS INTEGER) AS year,
  MAX(CAST(SUBSTRING(nomor FROM 10) AS INTEGER)) AS last_num
FROM pendaftar
WHERE nomor ~ '^LMB-[0-9]{4}-[0-9]+$'
GROUP BY 1
ON CONFLICT (year) DO UPDATE
  SET last_num = GREATEST(nomor_counter.last_num, EXCLUDED.last_num);

-- Drop redundant single-column indexes superseded by PK / composite indexes.
DROP INDEX IF EXISTS idx_lomba_kategori_lomba;
DROP INDEX IF EXISTS idx_pendaftar_lomba;
DROP INDEX IF EXISTS idx_pendaftar_status;
DROP INDEX IF EXISTS idx_lomba_status;

-- Targeted unique & composite indexes matching real query access patterns.
CREATE UNIQUE INDEX IF NOT EXISTS uq_pendaftar_nomor ON pendaftar(nomor);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pendaftar_juara
  ON pendaftar(lomba_id, kategori_id, juara_rank) WHERE juara_rank IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pendaftar_lomba_kat_status
  ON pendaftar(lomba_id, kategori_id, status);
CREATE INDEX IF NOT EXISTS idx_pendaftar_lomba_status_nomor
  ON pendaftar(lomba_id, status, nomor);
CREATE INDEX IF NOT EXISTS idx_pendaftar_status_created
  ON pendaftar(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pendaftar_created
  ON pendaftar(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lomba_status_urutan
  ON lomba(status, urutan);
