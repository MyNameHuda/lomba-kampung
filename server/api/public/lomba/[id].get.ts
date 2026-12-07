// GET /api/public/lomba/[id] — full data for public lomba detail page.
// Single parallel wave (lomba + kategori + approved pendaftar); groups,
// finalists, juara totals, and readiness are all derived in-memory.
import { defineEventHandler, getRouterParam, createError, setResponseHeader } from "h3";
import { parsePositiveInt } from "~~/server/utils/validation";
import { computeJuaraReadinessFromRows, getLombaById } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";
import { getPendaftarByLomba, groupApprovedPendaftar } from "~~/server/utils/db/pendaftar";

export default defineEventHandler(async (event) => {
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");

  const [l, kats, allDisetujui] = await Promise.all([
    getLombaById(id),
    getKategori(),
    getPendaftarByLomba(id, "disetujui"),
  ]);

  if (!l || l.status === "draft") {
    throw createError({ statusCode: 404, statusMessage: "Lomba tidak ditemukan" });
  }

  const eligibleKategori = Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [];
  const groups = groupApprovedPendaftar(allDisetujui, kats);
  const readiness = computeJuaraReadinessFromRows(eligibleKategori, allDisetujui);

  // Build finalis map + total juara directly from allDisetujui (zero extra queries).
  const finalisByKategori: Record<string, Array<{
    pendaftarId: number; nama: string; umur: number;
    jenisKelamin: "L" | "P"; juaraRank: number | null; kategoriId: string;
  }>> = {};
  for (const katId of eligibleKategori) {
    finalisByKategori[katId] = [];
  }

  let totalJuara = 0;
  for (const p of allDisetujui) {
    if (p.juaraRank !== null) totalJuara++;
    if (p.isFinalist === 1 && finalisByKategori[p.kategoriId]) {
      finalisByKategori[p.kategoriId].push({
        pendaftarId: p.id,
        nama: p.nama,
        umur: p.umur,
        jenisKelamin: p.jenisKelamin,
        juaraRank: p.juaraRank ?? null,
        kategoriId: p.kategoriId,
      });
    }
  }
  for (const arr of Object.values(finalisByKategori)) {
    arr.sort((a, b) => {
      const aIsJuara = a.juaraRank !== null ? 0 : 1;
      const bIsJuara = b.juaraRank !== null ? 0 : 1;
      if (aIsJuara !== bIsJuara) return aIsJuara - bIsJuara;
      if (aIsJuara === 0 && bIsJuara === 0) return a.juaraRank! - b.juaraRank!;
      return a.umur - b.umur;
    });
  }

  const totalFinalis = Object.values(finalisByKategori).reduce((sum, arr) => sum + arr.length, 0);
  const totalPeserta = groups.sections.reduce((sum, s) => sum + s.peserta.length, 0);

  const pjEntries: Array<{ katId: string; pj: { nama: string; kontak: string | null } }> = [];
  for (const katId of eligibleKategori) {
    const list = l.pjByKategori?.[katId] || [];
    for (const pj of list) {
      if (pj?.nama) pjEntries.push({ katId, pj });
    }
  }

  // Set cache header only after validating existence (never cache 400/404).
  setResponseHeader(event, "Cache-Control", "public, s-maxage=30, stale-while-revalidate=300");

  return {
    lomba: {
      id: l.id, nama: l.nama, emoji: l.emoji, deskripsi: l.deskripsi,
      syarat: l.syarat, kategoriEligible: l.kategoriEligible,
      status: l.status, pendaftaranDibuka: l.pendaftaranDibuka, faseEnabled: l.faseEnabled,
      pjByKategori: l.pjByKategori, jadwalByKategori: l.jadwalByKategori,
      kategoriTutupAt: l.kategoriTutupAt,
    },
    kategori: kats.map((k) => ({
      id: k.id, nama: k.nama, icon: k.icon,
      colorBg: k.colorBg, colorText: k.colorText, colorBorder: k.colorBorder,
    })),
    sections: groups.sections,
    finalisByKategori,
    pjEntries,
    totalPeserta,
    totalJuara,
    totalFinalis,
    readinessAllReady: readiness.allReady,
  };
});
