import { defineEventHandler, readBody, createError } from "h3";
// PATCH /api/admin/password
import { z } from "zod";
import {
  computePasswordToken,
  hashPassword,
  requireAuth,
  verifyPassword,
} from "~~/server/utils/auth";
import { getAdminPasswordHash, updateAdminPassword } from "~~/server/utils/db/settings";
import {
  assertRateLimitNotExceeded,
  clearRateLimit,
  getClientIp,
  hitRateLimit,
} from "~~/server/utils/rate-limit";

const schema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
});

export default defineEventHandler(async (event) => {
  const session = await requireAuth(event);
  const ip = getClientIp(event);
  const rlKey = `pwd:${ip}`;
  await assertRateLimitNotExceeded(event, rlKey, 5, "Terlalu banyak percobaan gagal");

  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "Password baru minimal 8 karakter" });
  }

  const currentHash = await getAdminPasswordHash();
  if (!currentHash) {
    throw createError({ statusCode: 500, statusMessage: "Settings belum ada" });
  }

  if (!verifyPassword(parsed.data.currentPassword, currentHash)) {
    await hitRateLimit(rlKey, 15 * 60);
    throw createError({ statusCode: 401, statusMessage: "Password lama salah" });
  }

  await clearRateLimit(rlKey);

  const newHash = hashPassword(parsed.data.newPassword);
  await updateAdminPassword(newHash);

  // Rotate this admin's session token so caller stays signed in while all
  // other active sessions are immediately revoked.
  await session.update({
    isAdmin: true,
    loginAt: Date.now(),
    pwToken: computePasswordToken(newHash),
  });

  return { ok: true };
});
