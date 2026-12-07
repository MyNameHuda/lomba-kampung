import { defineEventHandler, createError, getRouterParam } from "h3";
// POST /api/admin/lomba/[id]/kategori/[kid]/buka-semi-final
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { bukaSemiFinal } from "~~/server/utils/db/lomba";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const kid = getRouterParam(event, "kid");
  if (!kid) {
    throw createError({ statusCode: 400, statusMessage: "kid tidak valid" });
  }
  const ok = await bukaSemiFinal(id, kid);
  if (!ok) {
    throw createError({
      statusCode: 400,
      statusMessage: "Tidak bisa Buka Semi Final — pastikan lomba belum selesai dan belum ada Juara 1/2/3 yang dipilih",
    });
  }
  return { ok: true };
});
