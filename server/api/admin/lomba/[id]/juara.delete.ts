import { defineEventHandler, readBody, createError, getRouterParam } from "h3";
// DELETE /api/admin/lomba/[id]/juara — clear Juara rank for a pendaftar within lomba [id]
import { z } from "zod";
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { clearJuaraRank } from "~~/server/utils/db/pendaftar";

const schema = z.object({
  pendaftarId: z.number().int().positive(),
});

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const lombaId = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "pendaftarId wajib diisi" });
  }
  const ok = await clearJuaraRank(lombaId, parsed.data.pendaftarId);
  if (!ok) {
    throw createError({
      statusCode: 404,
      statusMessage: "Pendaftar tidak ditemukan pada lomba ini atau lomba sudah selesai",
    });
  }
  return { ok: true };
});
