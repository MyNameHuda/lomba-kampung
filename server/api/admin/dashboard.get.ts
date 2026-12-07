// GET /api/admin/dashboard — stats for admin dashboard.
// Single parallel wave: 1 grouped count query replaces separate status + per-lomba waves,
// lombaAktif is derived from lombaAll, and recent rows project only UI fields.
import { defineEventHandler } from "h3";
import { requireAuth } from "~~/server/utils/auth";
import {
  countPendaftarHadir,
  getPendaftarCountsByLombaAll,
  getRecentPendaftar,
} from "~~/server/utils/db/pendaftar";
import { getLomba } from "~~/server/utils/db/lomba";
import { getSettings } from "~~/server/utils/db/settings";

export default defineEventHandler(async (event) => {
  await requireAuth(event);

  const [hadir, countsData, lombaAll, recentRows, cfg] = await Promise.all([
    countPendaftarHadir(),
    getPendaftarCountsByLombaAll(),
    getLomba(true),
    getRecentPendaftar(5),
    getSettings(),
  ]);

  let lombaAktif = 0;
  const lombaWithCount = lombaAll.map((l) => {
    if (l.status === "aktif") lombaAktif++;
    return {
      id: l.id,
      nama: l.nama,
      emoji: l.emoji,
      status: l.status,
      count: countsData.byLomba.get(l.id)?.disetujui ?? 0,
    };
  });

  const recent = recentRows.map((p) => ({
    id: p.id,
    nomor: p.nomor,
    nama: p.nama,
    status: p.status,
    lombaId: p.lombaId,
    createdAt: p.createdAt,
  }));

  return {
    cfg,
    stats: {
      lombaAktif,
      totalPendaftar: countsData.totals.total,
      pending: countsData.totals.pending,
      disetujui: countsData.totals.disetujui,
      ditolak: countsData.totals.ditolak,
      hadir,
    },
    recent,
    lombaWithCount,
  };
});
