// GET /api/admin/lomba
// ?withCounts=1 → also returns per-lomba pendaftar count + juara summary + kategori
import { defineEventHandler, getQuery } from "h3";
import { requireAuth } from "~~/server/utils/auth";
import { getLomba } from "~~/server/utils/db/lomba";
import {
  getPendaftarCountsByLombaAll,
  getJuaraSummaryBatch,
} from "~~/server/utils/db/pendaftar";
import { getKategori } from "~~/server/utils/db/kategori";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const q = getQuery(event);
  const withCounts = q.withCounts === "1" || q.withCounts === "true";
  if (!withCounts) {
    const lomba = await getLomba(true);
    return { lomba };
  }

  // Parallel wave: fetch lomba, kategori, and per-lomba counts simultaneously.
  const [lomba, kats, countsData] = await Promise.all([
    getLomba(true),
    getKategori(),
    getPendaftarCountsByLombaAll(),
  ]);
  const juaraSummary = await getJuaraSummaryBatch(lomba);

  const countsRecord: Record<number, number> = {};
  for (const l of lomba) {
    countsRecord[l.id] = countsData.byLomba.get(l.id)?.disetujui ?? 0;
  }

  return {
    lomba,
    counts: countsRecord,
    juaraSummary,
    kats: kats.map((k) => ({
      id: k.id,
      nama: k.nama,
      colorBg: k.colorBg,
      colorText: k.colorText,
      colorBorder: k.colorBorder,
      icon: k.icon,
      min: k.min,
      max: k.max,
      autoAge: k.autoAge,
      inputMode: k.inputMode,
    })),
  };
});
