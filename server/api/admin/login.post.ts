import { defineEventHandler, readBody, createError } from "h3";
// Admin login — POST /api/admin/login
// Rate-limited (5 failed attempts / 15 min per IP), lazy-upgrades legacy sha256$
// hashes to scrypt$, and binds the sealed session cookie to the password token.
import { z } from "zod";
import { getAdminPasswordHash, updateAdminPassword } from "~~/server/utils/db/settings";
import {
  computePasswordToken,
  getAdminSession,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from "~~/server/utils/auth";
import {
  assertRateLimitNotExceeded,
  clearRateLimit,
  getClientIp,
  hitRateLimit,
} from "~~/server/utils/rate-limit";

const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_SEC = 15 * 60;

const schema = z.object({
  password: z.string().min(1).max(200),
});

export default defineEventHandler(async (event) => {
  const ip = getClientIp(event);
  const rlKey = `login:${ip}`;
  await assertRateLimitNotExceeded(
    event,
    rlKey,
    LOGIN_MAX_FAILURES,
    "Terlalu banyak percobaan login gagal. Coba lagi nanti"
  );

  const body = await readBody(event);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "Password wajib diisi" });
  }

  const hash = await getAdminPasswordHash();
  if (!hash) {
    throw createError({ statusCode: 500, statusMessage: "Admin password belum di-seed. Jalankan db:seed." });
  }

  if (!verifyPassword(parsed.data.password, hash)) {
    await hitRateLimit(rlKey, LOGIN_WINDOW_SEC);
    throw createError({ statusCode: 401, statusMessage: "Password salah" });
  }

  await clearRateLimit(rlKey);

  // Transparently upgrade legacy sha256$ hash to scrypt$ on successful login.
  let activeHash = hash;
  if (needsPasswordRehash(hash)) {
    activeHash = hashPassword(parsed.data.password);
    await updateAdminPassword(activeHash);
  }

  const session = await getAdminSession(event);
  await session.clear();
  await session.update({
    isAdmin: true,
    loginAt: Date.now(),
    pwToken: computePasswordToken(activeHash),
  });

  return { ok: true };
});
