// GET /api/health/keep-warm — called by Vercel Cron to keep serverless + Neon warm.
// When CRON_SECRET is configured in Vercel env, verifies Authorization: Bearer <secret>.
import { defineEventHandler, getHeader, createError, setResponseHeader } from "h3";
import { getPool } from "~~/server/utils/db/client";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (expectedSecret) {
    const authHeader = getHeader(event, "authorization");
    if (authHeader !== `Bearer ${expectedSecret}`) {
      throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
    }
  }

  try {
    await getPool().query("SELECT 1");
  } catch (e) {
    console.warn("[keep-warm] DB ping failed:", (e as Error).message);
  }

  return { ok: true, ts: Date.now() };
});
