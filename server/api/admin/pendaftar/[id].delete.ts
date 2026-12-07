import { defineEventHandler, getRouterParam } from "h3";
// DELETE /api/admin/pendaftar/[id]
import { requireAuth } from "~~/server/utils/auth";
import { parsePositiveInt } from "~~/server/utils/validation";
import { deletePendaftar } from "~~/server/utils/db/pendaftar";

export default defineEventHandler(async (event) => {
  await requireAuth(event);
  const id = parsePositiveInt(getRouterParam(event, "id"), "id");
  await deletePendaftar(id);
  return { ok: true };
});
