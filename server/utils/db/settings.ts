// Settings CRUD — app-wide configuration + admin password hash. Postgres port.
// Security: `getSettings()` intentionally omits `admin_password_hash` so callers
// (dashboard, backup, export, public pages) can never accidentally leak credential hashes.
import { get, run } from "./client";
import { toCamel } from "./internal";
import type { Settings } from "./types";

export async function getSettings(): Promise<Settings | null> {
  const row = await get(
    "SELECT id, app_name, kampung_name, tahun_aktif, updated_at FROM settings ORDER BY id LIMIT 1"
  );
  return toCamel<Settings>(row);
}

// Dedicated credential lookup — use ONLY in auth/login/password/reset handlers.
export async function getAdminPasswordHash(): Promise<string | null> {
  const row = await get<{ admin_password_hash: string }>(
    "SELECT admin_password_hash FROM settings ORDER BY id LIMIT 1"
  );
  return row?.admin_password_hash || null;
}

export async function updateSettings(s: {
  appName: string;
  kampungName: string;
  tahunAktif: string;
}): Promise<void> {
  const res = await run(
    `UPDATE settings
     SET app_name = $1, kampung_name = $2, tahun_aktif = $3,
         updated_at = EXTRACT(EPOCH FROM NOW())::bigint
     WHERE id = (SELECT id FROM settings ORDER BY id LIMIT 1)`,
    s.appName,
    s.kampungName,
    s.tahunAktif
  );
  if (res.changes === 0) {
    await run(
      `INSERT INTO settings (id, app_name, kampung_name, tahun_aktif, admin_password_hash)
       VALUES (1, $1, $2, $3, '')
       ON CONFLICT (id) DO UPDATE SET
         app_name = EXCLUDED.app_name,
         kampung_name = EXCLUDED.kampung_name,
         tahun_aktif = EXCLUDED.tahun_aktif,
         updated_at = EXTRACT(EPOCH FROM NOW())::bigint`,
      s.appName,
      s.kampungName,
      s.tahunAktif
    );
  }
}

export async function updateAdminPassword(newHash: string): Promise<void> {
  const res = await run(
    `UPDATE settings
     SET admin_password_hash = $1,
         updated_at = EXTRACT(EPOCH FROM NOW())::bigint
     WHERE id = (SELECT id FROM settings ORDER BY id LIMIT 1)`,
    newHash
  );
  if (res.changes === 0) {
    await run(
      `INSERT INTO settings (id, app_name, kampung_name, tahun_aktif, admin_password_hash)
       VALUES (1, 'Lomba Kampung', 'Kampung Kadu Jaya', 'HUT RI ke-81 (2026)', $1)
       ON CONFLICT (id) DO UPDATE SET
         admin_password_hash = EXCLUDED.admin_password_hash,
         updated_at = EXTRACT(EPOCH FROM NOW())::bigint`,
      newHash
    );
  }
}
