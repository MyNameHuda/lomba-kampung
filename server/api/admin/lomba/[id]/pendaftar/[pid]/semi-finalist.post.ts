import { defineEventHandler, readBody, createError, getRouterParam } from "h3";
// POST /api/admin/lomba/[id]/pendaftar/[pid]/semi-finalist
// Body: { status: 0 | 1 | null }
import { z } from "zod";
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { setSemiFinalist } from "~~/server/utils/db/pendaftar";

const schema = z.object({
  status: z.union([z.literal(0), z.literal(1), z.null()]),
});

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const lombaId = parsePositiveInt(getRouterParam(event, "id"), "lombaId");
  const pid = parsePositiveInt(getRouterParam(event, "pid"), "pid");
  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "status wajib 0/1/null" });
  }
  const ok = await setSemiFinalist(lombaId, pid, parsed.data.status);
  if (!ok) {
    throw createError({
      statusCode: 404,
      statusMessage: "Peserta belum lolos kualifikasi, tidak ditemukan pada lomba ini, atau lomba sudah selesai",
    });
  }
  return { ok: true };
});
