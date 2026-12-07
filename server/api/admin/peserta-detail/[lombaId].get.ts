// GET /api/admin/peserta-detail/[lombaId] — approved peserta for a single lomba grouped by kategori.
import { defineEventHandler, getRouterParam, createError } from "h3";
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { getLombaById } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";
import { getPendaftarByLomba } from "~~/server/utils/db/pendaftar";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "lombaId"), "lombaId");

  const [l, kats, approved] = await Promise.all([
    getLombaById(id),
    getKategori(),
    getPendaftarByLomba(id, "disetujui"),
  ]);
  if (!l) {
    throw createError({ statusCode: 404, statusMessage: "Lomba tidak ditemukan" });
  }

  const katMap = new Map(kats.map((k) => [k.id, k]));
  const byKategori: Record<string, Array<{
    id: number;
    nomor: string;
    nama: string;
    umur: number;
    jenisKelamin: "L" | "P";
    kategori: string;
    kategoriColor: string;
    hadir: boolean;
    status: string;
  }>> = {};

  for (const p of approved) {
    if (!byKategori[p.kategoriId]) byKategori[p.kategoriId] = [];
    const kat = katMap.get(p.kategoriId);
    byKategori[p.kategoriId].push({
      id: p.id,
      nomor: p.nomor,
      nama: p.nama,
      umur: p.umur,
      jenisKelamin: p.jenisKelamin,
      kategori: kat?.nama || p.kategoriId,
      kategoriColor: kat?.colorBorder || "#E5E7EB",
      hadir: p.hadir,
      status: p.status,
    });
  }
  return { lomba: l, kats, byKategori };
});
