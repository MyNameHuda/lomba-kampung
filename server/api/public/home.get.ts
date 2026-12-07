// GET /api/public/home — data needed by the public home page (lomba list + kategori + settings).
// Intentionally user-agnostic (no isAdmin / cookies) so Vercel edge cache
// cannot poison responses across admin and public visitors.
import { defineEventHandler, setResponseHeader } from "h3";
import { getLomba } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";
import { getSettings } from "~~/server/utils/db/settings";
import { countPendaftarByLombaBatch } from "~~/server/utils/db/pendaftar";

export default defineEventHandler(async (event) => {
  // Parallel: 3 lightweight reads. Draft lomba are hidden from public view
  // (clicking a draft lomba on /lomba/[id] returns 404).
  const [allRows, kats, cfg] = await Promise.all([
    getLomba(true),
    getKategori(),
    getSettings(),
  ]);
  const rows = allRows.filter((l) => l.status !== "draft");

  // Single batched COUNT(*) for all public lomba.
  const countByLomba = await countPendaftarByLombaBatch(
    rows.map((l) => l.id),
    "disetujui"
  );

  const lomba = rows.map((l) => ({
    id: l.id,
    nama: l.nama,
    emoji: l.emoji,
    deskripsi: l.deskripsi,
    kategoriEligible: Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [],
    count: countByLomba.get(l.id) ?? 0,
    status: l.status,
    pendaftaranDibuka: l.pendaftaranDibuka,
    jadwalByKategori: l.jadwalByKategori || {},
  }));

  setResponseHeader(event, "Cache-Control", "public, s-maxage=15, stale-while-revalidate=300");

  return {
    lomba,
    kategori: kats.map((k) => ({
      id: k.id,
      nama: k.nama,
      icon: k.icon,
      min: k.min,
      max: k.max,
      urutan: k.urutan,
      autoAge: k.autoAge,
      colorBg: k.colorBg,
      colorText: k.colorText,
      colorBorder: k.colorBorder,
    })),
    cfg: {
      appName: cfg?.appName || "Lomba Kampung",
      kampungName: cfg?.kampungName || "Kampung Kadu Jaya",
      tahunAktif: cfg?.tahunAktif || "HUT RI ke-81 (2026)",
    },
  };
});
