// GET /api/admin/lomba/[id]/juara-page — juara picker page data.
// Single parallel wave (lomba + kategori + approved pendaftar); derives
// readiness, kualStatus, and semiStatus 100% in memory (eliminates ~15+ N+1 queries).
import { defineEventHandler, getRouterParam, createError } from "h3";
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { computeJuaraReadinessFromRows, getLombaById } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";
import { getPendaftarByLomba } from "~~/server/utils/db/pendaftar";
import type { Pendaftar } from "~~/server/utils/db/types";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");

  const [lomba, kats, allPendaftar] = await Promise.all([
    getLombaById(id),
    getKategori(),
    getPendaftarByLomba(id, "disetujui"),
  ]);
  if (!lomba) {
    throw createError({ statusCode: 404, statusMessage: "Lomba tidak ditemukan" });
  }

  const katMap = new Map(kats.map((k) => [k.id, k]));
  const eligibleKategori = Array.isArray(lomba.kategoriEligible) ? lomba.kategoriEligible : [];
  const readiness = computeJuaraReadinessFromRows(eligibleKategori, allPendaftar);

  // Single O(P) pass to group approved participants by kategoriId
  const byKat = new Map<string, Pendaftar[]>();
  for (const p of allPendaftar) {
    let list = byKat.get(p.kategoriId);
    if (!list) { list = []; byKat.set(p.kategoriId, list); }
    list.push(p);
  }

  const sections = eligibleKategori.map((kid) => {
    const k = katMap.get(kid);
    const rows = byKat.get(kid) ?? [];

    let kualLolos = 0, kualGugur = 0, kualPending = 0;
    let semiLolos = 0, semiGugur = 0, semiPending = 0, semiTotal = 0;

    const pendaftar = rows
      .map((p) => {
        if (p.isFinalist === 1) {
          kualLolos++;
          semiTotal++;
          if (p.isSemiFinalist === 1) semiLolos++;
          else if (p.isSemiFinalist === 0) semiGugur++;
          else semiPending++;
        } else if (p.isFinalist === 0) {
          kualGugur++;
        } else {
          kualPending++;
        }
        return {
          id: p.id,
          nomor: p.nomor,
          nama: p.nama,
          umur: p.umur,
          jenisKelamin: p.jenisKelamin as "L" | "P",
          isFinalist: p.isFinalist,
          isSemiFinalist: p.isSemiFinalist,
          juaraRank: p.juaraRank,
        };
      })
      .sort((a, b) => a.umur - b.umur || a.nomor.localeCompare(b.nomor));

    const kualTotal = rows.length;
    return {
      kategoriId: kid,
      kategoriNama: k?.nama || kid,
      kategoriIcon: k?.icon || "fa-user",
      kategoriColorBg: k?.colorBg || "#F9FAFB",
      kategoriColorText: k?.colorText || "#1F2937",
      kategoriColorBorder: k?.colorBorder || "#E5E7EB",
      ageRange: k ? (k.max >= 999 ? `${k.min}+ tahun` : `${k.min}–${k.max} tahun`) : "",
      pendaftar,
      kualStatus: {
        lolos: kualLolos,
        gugur: kualGugur,
        pending: kualPending,
        total: kualTotal,
        readyToTutup: kualTotal > 0 && kualPending === 0,
      },
      tutupAt: lomba.kategoriTutupAt?.kual?.[kid] ?? null,
      semiStatus: {
        lolos: semiLolos,
        gugur: semiGugur,
        pending: semiPending,
        total: semiTotal,
        readyToTutup: semiTotal > 0 && semiPending === 0,
      },
      semiTutupAt: lomba.kategoriTutupAt?.semi?.[kid] ?? null,
    };
  });

  return {
    lomba: {
      id: lomba.id,
      nama: lomba.nama,
      emoji: lomba.emoji,
      status: lomba.status,
      faseEnabled: lomba.faseEnabled,
    },
    sections,
    readiness,
  };
});
