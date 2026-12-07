import { defineEventHandler, setResponseHeader } from "h3";
// Session check — GET /api/admin/check-session
// Used by the global route middleware and client-side admin badge check.
import { hasSessionCookie, isAuthenticated } from "~~/server/utils/auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store, private");
  // Fast-path for anonymous visitors: avoid invoking useSession (which would
  // issue a Set-Cookie header for an empty session).
  if (!hasSessionCookie(event)) {
    return { isAdmin: false };
  }
  const ok = await isAuthenticated(event);
  return { isAdmin: ok };
});
