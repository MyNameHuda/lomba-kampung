import { defineEventHandler, readBody, createError, getRouterParam } from "h3";
// POST /api/admin/lomba/[id]/copy-from — bulk copy from another lomba
import { z } from "zod";
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { bulkCopyPendaftar } from "~~/server/utils/db/pendaftar";
import { getLombaById } from "~~/server/utils/db/lomba";

const schema = z.object({
  sourceLombaId: z.number().int().positive(),
});

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const targetLombaId = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "sourceLombaId wajib diisi" });
  }
  if (parsed.data.sourceLombaId === targetLombaId) {
    throw createError({ statusCode: 400, statusMessage: "Lomba sumber dan target tidak boleh sama" });
  }

  const [target, source] = await Promise.all([
    getLombaById(targetLombaId),
    getLombaById(parsed.data.sourceLombaId),
  ]);
  if (!target) {
    throw createError({ statusCode: 404, statusMessage: "Lomba target tidak ditemukan" });
  }
  if (!source) {
    throw createError({ statusCode: 404, statusMessage: "Lomba sumber tidak ditemukan" });
  }

  const result = await bulkCopyPendaftar(
    parsed.data.sourceLombaId,
    targetLombaId,
    target.kategoriEligible
  );
  return { ok: true, ...result };
});
