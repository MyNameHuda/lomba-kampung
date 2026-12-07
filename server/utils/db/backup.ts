// Backup / reset — transactional snapshot export (without password hash)
// and transactional reset in safe FK order.
import { tx, type DbRow } from "./client";
import { toCamel, toCamelAll } from "./internal";
import type { Kategori, Lomba, Pendaftar, Pj, Settings } from "./types";

export async function exportAllData(): Promise<{
  settings: Settings | null;
  kategori: Kategori[];
  lomba: Lomba[];
  pendaftar: Pendaftar[];
  exportedAt: string;
}> {
  return await tx(
    async (q) => {
      // Run sequentially on the single transaction client (pg@9 deprecates
      // concurrent client.query() calls on the same pg.Client).
      const settingsRow = await q.one<DbRow>(
        "SELECT id, app_name, kampung_name, tahun_aktif, updated_at FROM settings ORDER BY id LIMIT 1"
      );
      const katRows = await q.query<DbRow>("SELECT * FROM kategori ORDER BY urutan, min");
      const lombaRows = await q.query<DbRow>("SELECT * FROM lomba ORDER BY urutan");
      const pjRows = await q.query<{
        lomba_id: number;
        kategori_id: string;
        pj_nama: string;
        pj_kontak: string | null;
        urutan: number;
      }>(
        "SELECT lomba_id, kategori_id, pj_nama, pj_kontak, urutan FROM lomba_kategori ORDER BY lomba_id, kategori_id, urutan"
      );
      const jadwalRows = await q.query<{
        lomba_id: number;
        kategori_id: string;
        tanggal: number | null;
        jam: string | null;
      }>(
        "SELECT lomba_id, kategori_id, tanggal, jam FROM lomba_jadwal WHERE tanggal IS NOT NULL OR jam IS NOT NULL"
      );
      const pendaftarRows = await q.query<DbRow>("SELECT * FROM pendaftar ORDER BY created_at DESC");

      const pjMap = new Map<number, Record<string, Pj[]>>();
      for (const r of pjRows) {
        let m = pjMap.get(r.lomba_id);
        if (!m) { m = {}; pjMap.set(r.lomba_id, m); }
        if (!m[r.kategori_id]) m[r.kategori_id] = [];
        m[r.kategori_id].push({ nama: r.pj_nama, kontak: r.pj_kontak });
      }

      const jadwalMap = new Map<
        number,
        Record<string, { kategoriId: string; tanggal: number | null; jam: string | null }>
      >();
      for (const r of jadwalRows) {
        let m = jadwalMap.get(r.lomba_id);
        if (!m) { m = {}; jadwalMap.set(r.lomba_id, m); }
        m[r.kategori_id] = { kategoriId: r.kategori_id, tanggal: r.tanggal, jam: r.jam };
      }

      const lomba = toCamelAll<Lomba>(lombaRows).map((l) => {
        let kual: Record<string, number | null> = {};
        let semi: Record<string, number | null> = {};
        if (l.phase) {
          try {
            const p = JSON.parse(l.phase);
            if (p && typeof p === "object" && !Array.isArray(p)) {
              if (p.kual || p.semi) {
                kual = p.kual || {};
                semi = p.semi || {};
              } else {
                kual = p;
              }
            }
          } catch {
            // ignore invalid phase JSON
          }
        }
        return {
          ...l,
          pjByKategori: pjMap.get(l.id) || {},
          kategoriTutupAt: { kual, semi },
          jadwalByKategori: jadwalMap.get(l.id) || {},
        };
      });

      return {
        settings: toCamel<Settings>(settingsRow),
        kategori: toCamelAll<Kategori>(katRows),
        lomba,
        pendaftar: toCamelAll<Pendaftar>(pendaftarRows),
        exportedAt: new Date().toISOString(),
      };
    },
    { isolation: "REPEATABLE READ", readOnly: true }
  );
}

export async function resetAllData(keepKategori = true): Promise<void> {
  await tx(async (q) => {
    // Delete in safe FK dependency order: pendaftar -> lomba (cascades PJ/jadwal) -> kategori
    await q.run("DELETE FROM pendaftar");
    await q.run("DELETE FROM lomba");
    await q.run("DELETE FROM nomor_counter");
    if (!keepKategori) {
      await q.run("DELETE FROM kategori");
    }
  });
}
