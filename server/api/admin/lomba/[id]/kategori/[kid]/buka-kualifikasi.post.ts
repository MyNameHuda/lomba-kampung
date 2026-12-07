import { defineEventHandler, createError, getRouterParam } from "h3";
// POST /api/admin/lomba/[id]/kategori/[kid]/buka-kualifikasi
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { bukaKualifikasiKategori } from "~~/server/utils/db/lomba";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const kid = getRouterParam(event, "kid");
  if (!kid) {
    throw createError({ statusCode: 400, statusMessage: "kid tidak valid" });
  }
  const ok = await bukaKualifikasiKategori(id, kid);
  if (!ok) {
    throw createError({
      statusCode: 400,
      statusMessage: "Tidak bisa Buka — pastikan lomba belum selesai, Semi Final belum ditutup, dan belum ada Juara 1/2/3",
    });
  }
  return { ok: true };
});
