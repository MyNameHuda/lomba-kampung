// GET /api/public/pendaftar-sukses/[nomor] — minimal receipt data for the success page.
// Security: returns only minimal public receipt fields (no internal flags/notes/noWa)
// and avoids caching missing/404 responses.
import { defineEventHandler, getRouterParam, createError, setResponseHeader } from "h3";
import { getPendaftarByNomor } from "~~/server/utils/db/pendaftar";
import { getLombaById } from "~~/server/utils/db/lomba";
import { getKategori } from "~~/server/utils/db/kategori";
import { getSettings } from "~~/server/utils/db/settings";

const NOMOR_RE = /^[A-Z0-9-]{3,32}$/i;

export default defineEventHandler(async (event) => {
  const nomor = (getRouterParam(event, "nomor") || "").trim();
  if (!nomor || !NOMOR_RE.test(nomor)) {
    throw createError({ statusCode: 400, statusMessage: "nomor tidak valid" });
  }

  const [p, cfg, kats] = await Promise.all([
    getPendaftarByNomor(nomor),
    getSettings(),
    getKategori(),
  ]);

  if (!p) {
    setResponseHeader(event, "Cache-Control", "no-store");
    return {
      pendaftar: null,
      lomba: null,
      kategori: null,
      cfg: cfg ? { appName: cfg.appName, kampungName: cfg.kampungName, tahunAktif: cfg.tahunAktif } : null,
    };
  }

  const l = await getLombaById(p.lombaId);
  const k = kats.find((kk) => kk.id === p.kategoriId);

  setResponseHeader(event, "Cache-Control", "public, s-maxage=30, stale-while-revalidate=300");

  return {
    pendaftar: {
      id: p.id,
      nomor: p.nomor,
      nama: p.nama,
      umur: p.umur,
      jenisKelamin: p.jenisKelamin,
      status: p.status,
    },
    lomba: l ? { id: l.id, nama: l.nama, emoji: l.emoji } : null,
    kategori: k ? { id: k.id, nama: k.nama } : null,
    cfg: cfg ? { appName: cfg.appName, kampungName: cfg.kampungName, tahunAktif: cfg.tahunAktif } : null,
  };
});
