import { defineEventHandler, readBody, createError } from "h3";
// POST /api/admin/pendaftar/bulk — single-query bulk approve/reject/delete
import { z } from "zod";
import { requireAuth } from "~~/server/utils/auth";
import { bulkDeletePendaftar, bulkUpdatePendaftarStatus } from "~~/server/utils/db/pendaftar";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    ids: z.array(z.number().int().positive()).min(1).max(500),
  }),
  z.object({
    action: z.literal("reject"),
    ids: z.array(z.number().int().positive()).min(1).max(500),
    alasanTolak: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("delete"),
    ids: z.array(z.number().int().positive()).min(1).max(500),
  }),
]);

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: parsed.error.issues[0]?.message || "Input tidak valid" });
  }
  const { action, ids } = parsed.data;
  const uniqueIds = Array.from(new Set(ids));

  let affected = 0;
  if (action === "approve") {
    affected = await bulkUpdatePendaftarStatus(uniqueIds, "disetujui");
  } else if (action === "reject") {
    affected = await bulkUpdatePendaftarStatus(
      uniqueIds,
      "ditolak",
      parsed.data.alasanTolak ?? null
    );
  } else {
    affected = await bulkDeletePendaftar(uniqueIds);
  }
  return { ok: true, count: affected };
});
