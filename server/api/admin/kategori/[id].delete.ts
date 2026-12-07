import { defineEventHandler, createError, getRouterParam } from "h3";
// DELETE /api/admin/kategori/[id]
import { requireAuth } from "~~/server/utils/auth";
import { deleteKategori } from "~~/server/utils/db/kategori";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = getRouterParam(event, "id");
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: "id wajib diisi" });
  }
  const result = await deleteKategori(id);
  if (!result.ok) {
    throw createError({
      statusCode: 409,
      statusMessage: `Kategori tidak dapat dihapus karena masih digunakan oleh ${result.refCount} pendaftar`,
    });
  }
  if (result.notFound) {
    throw createError({ statusCode: 404, statusMessage: "Kategori tidak ditemukan" });
  }
  return { ok: true };
});
