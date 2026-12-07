import { defineEventHandler, setResponseHeader, setResponseStatus } from "h3";
// Health check — public.
// GET /api/health
// Returns 200 { ok: true, db: "up", ts } or 503 { ok: false, db: "down", ts }
import { getPool } from "~~/server/utils/db/client";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  try {
    await getPool().query("SELECT 1");
    return { ok: true, db: "up", ts: Date.now() };
  } catch {
    setResponseStatus(event, 503);
    return { ok: false, db: "down", ts: Date.now() };
  }
});
