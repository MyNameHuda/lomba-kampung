// Kategori CRUD — age-group definitions. Postgres port.
import { all, run, tx } from "./client";
import { toCamelAll } from "./internal";
import type { Kategori } from "./types";

export async function getKategori(): Promise<Kategori[]> {
  const rows = await all("SELECT * FROM kategori ORDER BY urutan, min");
  return toCamelAll<Kategori>(rows);
}

// Single atomic upsert (eliminates check-then-write TOCTOU race).
export async function upsertKategori(k: Omit<Kategori, "createdAt">): Promise<void> {
  await run(
    `INSERT INTO kategori (id, nama, icon, min, max, urutan, auto_age, input_mode, color_bg, color_text, color_border)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (id) DO UPDATE SET
       nama = EXCLUDED.nama,
       icon = EXCLUDED.icon,
       min = EXCLUDED.min,
       max = EXCLUDED.max,
       urutan = EXCLUDED.urutan,
       auto_age = EXCLUDED.auto_age,
       input_mode = EXCLUDED.input_mode,
       color_bg = EXCLUDED.color_bg,
       color_text = EXCLUDED.color_text,
       color_border = EXCLUDED.color_border`,
    k.id,
    k.nama,
    k.icon,
    k.min,
    k.max,
    k.urutan,
    k.autoAge ? 1 : 0,
    k.inputMode,
    k.colorBg,
    k.colorText,
    k.colorBorder
  );
}

// Transactional delete: blocks deletion if any pendaftar references this kategori,
// and cleans stale references from lomba.kategori_eligible JSON arrays so
// markLombaSelesai() can never become permanently stuck.
export async function deleteKategori(
  id: string
): Promise<{ ok: true; notFound: boolean } | { ok: false; refCount: number }> {
  return await tx(async (q) => {
    const refRow = await q.one<{ c: number }>(
      "SELECT COUNT(*) as c FROM pendaftar WHERE kategori_id = $1",
      id
    );
    const refCount = Number(refRow?.c ?? 0);
    if (refCount > 0) {
      return { ok: false, refCount };
    }

    const lombaRows = await q.query<{ id: number; kategori_eligible: string }>(
      "SELECT id, kategori_eligible FROM lomba WHERE kategori_eligible LIKE $1",
      `%${id}%`
    );
    for (const l of lombaRows) {
      let arr: string[];
      try {
        arr = JSON.parse(l.kategori_eligible);
      } catch {
        continue;
      }
      if (!Array.isArray(arr) || !arr.includes(id)) continue;
      const filtered = arr.filter((kid) => kid !== id);
      await q.run(
        "UPDATE lomba SET kategori_eligible = $1 WHERE id = $2",
        JSON.stringify(filtered),
        l.id
      );
    }

    const del = await q.run("DELETE FROM kategori WHERE id = $1", id);
    return { ok: true, notFound: del.changes === 0 };
  });
}
