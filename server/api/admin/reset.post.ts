import { defineEventHandler, readBody, createError } from "h3";
// POST /api/admin/reset — destructive: delete all lomba + pendaftar
// Requires both explicit confirmation AND current admin password re-auth.
import { z } from "zod";
import { requireAuth, verifyPassword } from "~~/server/utils/auth";
import { getAdminPasswordHash } from "~~/server/utils/db/settings";
import { resetAllData } from "~~/server/utils/db/backup";
import {
  assertRateLimitNotExceeded,
  clearRateLimit,
  getClientIp,
  hitRateLimit,
} from "~~/server/utils/rate-limit";

const schema = z.object({
  confirm: z.literal(true),
  currentPassword: z.string().min(1).max(200),
  keepKategori: z.boolean().default(true),
});

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const ip = getClientIp(event);
  const rlKey = `reset:${ip}`;
  await assertRateLimitNotExceeded(event, rlKey, 5, "Terlalu banyak percobaan reset gagal");

  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "Konfirmasi dan password admin wajib diisi" });
  }

  const hash = await getAdminPasswordHash();
  if (!hash || !verifyPassword(parsed.data.currentPassword, hash)) {
    await hitRateLimit(rlKey, 15 * 60);
    throw createError({ statusCode: 401, statusMessage: "Password admin salah" });
  }

  await clearRateLimit(rlKey);
  await resetAllData(parsed.data.keepKategori);
  return { ok: true };
});
