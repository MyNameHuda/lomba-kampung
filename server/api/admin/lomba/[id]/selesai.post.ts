import { defineEventHandler, createError, getRouterParam } from "h3";
// POST /api/admin/lomba/[id]/selesai — mark lomba as selesai
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { getJuaraReadinessFromLomba, getLombaById, markLombaSelesai } from "~~/server/utils/db/lomba";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const lomba = await getLombaById(id);
  if (!lomba) {
    throw createError({ statusCode: 404, statusMessage: "Lomba tidak ditemukan" });
  }
  if (lomba.status !== "aktif") {
    throw createError({ statusCode: 400, statusMessage: "Hanya lomba berstatus aktif yang bisa diselesaikan" });
  }
  const readiness = await getJuaraReadinessFromLomba(lomba);
  if (!readiness.allReady) {
    throw createError({
      statusCode: 400,
      statusMessage: `Lomba belum siap selesai — Juara 1/2 belum lengkap di ${readiness.missingKategori.length} kategori`,
    });
  }
  await markLombaSelesai(id);
  return { ok: true };
});
