// GET /api/admin/peserta-list — list of ALL lomba with disetujui + pending counts in 1 parallel wave.
import { defineEventHandler } from "h3";
import { requireAuth } from "~~/server/utils/auth";
import { getLomba } from "~~/server/utils/db/lomba";
import { getPendaftarCountsByLombaAll } from "~~/server/utils/db/pendaftar";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const [lombaAll, countsData] = await Promise.all([
    getLomba(true),
    getPendaftarCountsByLombaAll(),
  ]);
  const items = lombaAll.map((l) => {
    const c = countsData.byLomba.get(l.id) ?? { disetujui: 0, pending: 0, total: 0 };
    return {
      id: l.id,
      nama: l.nama,
      emoji: l.emoji,
      status: l.status,
      kategoriEligible: l.kategoriEligible,
      count: c.disetujui,
      pending: c.pending,
      total: c.total,
    };
  });
  return { items };
});
