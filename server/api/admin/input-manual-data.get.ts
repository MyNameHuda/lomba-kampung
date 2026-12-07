// GET /api/admin/input-manual-data — initial data for input-manual page.
// Fetches only `disetujui` rows at SQL level and builds sourceByLomba in O(L^2).
import { defineEventHandler } from "h3";
import { requireAuth } from "~~/server/utils/auth";
import { getLomba } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";
import { getPendaftarByStatus } from "~~/server/utils/db/pendaftar";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const [lombaAll, kats, approvedPendaftar] = await Promise.all([
    getLomba(true),
    getKategori(),
    getPendaftarByStatus("disetujui"),
  ]);

  const katMap = new Map(kats.map((k) => [k.id, k]));

  // Single O(P) pass to group approved participants by lombaId
  const pesertaByLomba: Record<number, Array<{
    id: number;
    nomor: string;
    nama: string;
    umur: number;
    jenisKelamin: "L" | "P";
    kategoriId: string;
    kategori: string;
    hadir: boolean;
    sumber: string;
    createdAt: number;
  }>> = {};

  for (const p of approvedPendaftar) {
    let list = pesertaByLomba[p.lombaId];
    if (!list) { list = []; pesertaByLomba[p.lombaId] = list; }
    list.push({
      id: p.id,
      nomor: p.nomor,
      nama: p.nama,
      umur: p.umur,
      jenisKelamin: p.jenisKelamin,
      kategoriId: p.kategoriId,
      kategori: katMap.get(p.kategoriId)?.nama || p.kategoriId,
      hadir: p.hadir,
      sumber: p.sumber,
      createdAt: p.createdAt,
    });
  }

  // Source-by-lomba: O(L^2) using precomputed pesertaByLomba counts
  const sourceByLomba: Record<number, Array<{
    id: number;
    nama: string;
    emoji: string;
    count: number;
    sharedKategori: string[];
  }>> = {};
  for (const l of lombaAll) {
    const set = new Set(l.kategoriEligible);
    sourceByLomba[l.id] = lombaAll
      .filter((other) => other.id !== l.id && other.kategoriEligible.some((kid) => set.has(kid)))
      .map((other) => ({
        id: other.id,
        nama: other.nama,
        emoji: other.emoji,
        count: pesertaByLomba[other.id]?.length ?? 0,
        sharedKategori: other.kategoriEligible.filter((kid) => set.has(kid)),
      }));
  }

  return {
    lombaList: lombaAll.map((l) => ({
      id: l.id,
      nama: l.nama,
      emoji: l.emoji,
      status: l.status,
      urutan: l.urutan,
      kategoriEligible: l.kategoriEligible,
    })),
    kats: kats.map((k) => ({
      id: k.id,
      nama: k.nama,
      min: k.min,
      max: k.max,
      autoAge: k.autoAge,
      inputMode: k.inputMode,
      urutan: k.urutan,
      icon: k.icon,
      colorBg: k.colorBg,
      colorText: k.colorText,
      colorBorder: k.colorBorder,
    })),
    pesertaByLomba,
    sourceByLomba,
  };
});
