import { defineEventHandler, createError, getRouterParam } from "h3";
// POST /api/admin/lomba/[id]/kategori/[kid]/tutup-kualifikasi
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { tutupKualifikasiKategori } from "~~/server/utils/db/lomba";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const kid = getRouterParam(event, "kid");
  if (!kid) {
    throw createError({ statusCode: 400, statusMessage: "kid tidak valid" });
  }
  const ok = await tutupKualifikasiKategori(id, kid);
  if (!ok) {
    throw createError({
      statusCode: 400,
      statusMessage: "Belum bisa Tutup — pastikan ada peserta, semua sudah di-Loloskan/Gugur, dan lomba belum selesai",
    });
  }
  return { ok: true };
});
