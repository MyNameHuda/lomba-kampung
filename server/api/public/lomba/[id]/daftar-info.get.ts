// GET /api/public/lomba/[id]/daftar-info — minimal info needed by the daftar form
import { defineEventHandler, getRouterParam, createError, setResponseHeader } from "h3";
import { parsePositiveInt } from "~~/server/utils/validation";
import { getLombaById } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";

export default defineEventHandler(async (event) => {
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");

  const [l, allKats] = await Promise.all([
    getLombaById(id),
    getKategori(),
  ]);
  if (!l || l.status !== "aktif" || !l.pendaftaranDibuka) {
    throw createError({ statusCode: 404, statusMessage: "Lomba tidak menerima pendaftaran" });
  }

  const eligibleSet = new Set(l.kategoriEligible);
  const kats = allKats.filter((k) => eligibleSet.has(k.id));

  // Set cache header only on valid open registration response (avoid caching 404).
  setResponseHeader(event, "Cache-Control", "public, s-maxage=30, stale-while-revalidate=300");

  return {
    lomba: { id: l.id, nama: l.nama, emoji: l.emoji },
    kategori: kats.map((k) => ({
      id: k.id,
      nama: k.nama,
      icon: k.icon,
      min: k.min,
      max: k.max,
      autoAge: k.autoAge,
      inputMode: k.inputMode,
    })),
  };
});
