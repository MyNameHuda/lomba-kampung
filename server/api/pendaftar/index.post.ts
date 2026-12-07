import { defineEventHandler, readBody, createError } from "h3";
// Public pendaftar POST — warga submits 3-step form.
// POST /api/pendaftar
import { z } from "zod";
import { get } from "~~/server/utils/db/client";
import { getLombaById } from "~~/server/utils/db/lomba";
import { createPendaftar } from "~~/server/utils/db/pendaftar";
import { getKategori } from "~~/server/utils/db/kategori";
import { enforceRateLimit, getClientIp } from "~~/server/utils/rate-limit";
import { publicKategoriName } from "~/utils/format";

const REGISTER_LIMIT = 15;
const REGISTER_WINDOW_SEC = 10 * 60; // 15 registrations / 10 min per IP

const schema = z.object({
  lombaId: z.number().int().positive(),
  nama: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
  jenisKelamin: z.enum(["L", "P"]),
  kategoriId: z.string().min(1).max(50),
  umur: z.number().int().min(0).max(120),
});

export default defineEventHandler(async (event) => {
  const ip = getClientIp(event);
  await enforceRateLimit(
    event,
    `daftar:${ip}`,
    REGISTER_LIMIT,
    REGISTER_WINDOW_SEC,
    "Terlalu banyak pendaftaran dari perangkat ini. Coba lagi nanti"
  );

  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message || "Input tidak valid" });
  }
  const data = parsed.data;

  // Enforce gender match for explicit gender-split categories
  if (data.kategoriId === "k_anak_l" && data.jenisKelamin !== "L") {
    throw createError({ statusCode: 400, statusMessage: "Kategori Anak (Laki-laki) khusus untuk Laki-laki" });
  }
  if (data.kategoriId === "k_anak_p" && data.jenisKelamin !== "P") {
    throw createError({ statusCode: 400, statusMessage: "Kategori Anak (Perempuan) khusus untuk Perempuan" });
  }

  // Parallel fetch: lomba + kategori
  const [lomba, kats] = await Promise.all([
    getLombaById(data.lombaId),
    getKategori(),
  ]);
  if (!lomba) {
    throw createError({ statusCode: 404, statusMessage: "Lomba tidak ditemukan" });
  }
  if (lomba.status !== "aktif") {
    throw createError({ statusCode: 400, statusMessage: "Lomba ini tidak menerima pendaftaran" });
  }
  if (!lomba.pendaftaranDibuka) {
    throw createError({ statusCode: 400, statusMessage: "Pendaftaran lomba ini sudah ditutup" });
  }
  if (!lomba.kategoriEligible.includes(data.kategoriId)) {
    throw createError({ statusCode: 400, statusMessage: "Kategori tidak eligible untuk lomba ini" });
  }

  const kat = kats.find((k) => k.id === data.kategoriId);
  if (!kat) {
    throw createError({ statusCode: 400, statusMessage: "Kategori tidak valid" });
  }
  if (data.umur < kat.min || data.umur > kat.max) {
    throw createError({
      statusCode: 400,
      statusMessage: `Umur ${data.umur} tidak sesuai kategori ${publicKategoriName(kat.id)} (${kat.min}–${kat.max} tahun)`,
    });
  }

  // Prevent accidental / spam duplicate registration in the same lomba + kategori
  const dup = await get<{ id: number }>(
    `SELECT id FROM pendaftar
     WHERE lomba_id = $1 AND kategori_id = $2
       AND LOWER(TRIM(nama)) = LOWER($3)
       AND status != 'ditolak'
     LIMIT 1`,
    data.lombaId,
    data.kategoriId,
    data.nama.trim()
  );
  if (dup) {
    throw createError({
      statusCode: 409,
      statusMessage: `Peserta "${data.nama.trim()}" sudah terdaftar pada kategori ini`,
    });
  }

  // Create pendaftar — atomic nomor assignment inside tx()
  const result = await createPendaftar({
    nama: data.nama.trim(),
    jenisKelamin: data.jenisKelamin,
    kategoriId: data.kategoriId,
    umur: data.umur,
    lombaId: data.lombaId,
    sumber: "publik",
  });

  return {
    ok: true,
    id: result.id,
    nomor: result.nomor,
  };
});
