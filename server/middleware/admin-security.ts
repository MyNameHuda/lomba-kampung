// Global security headers + admin API cache & CSRF origin guard.
import { defineEventHandler, getHeader, getMethod, getRequestURL, setResponseHeader, createError } from "h3";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export default defineEventHandler((event) => {
  // Baseline security headers on all responses
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "X-Frame-Options", "DENY");
  setResponseHeader(event, "Referrer-Policy", "strict-origin-when-cross-origin");

  const url = getRequestURL(event);
  if (!url.pathname.startsWith("/api/admin/")) return;

  // Never cache any admin API response in browsers or CDNs
  setResponseHeader(event, "Cache-Control", "no-store, private");
  setResponseHeader(event, "Pragma", "no-cache");

  // Defense-in-depth CSRF check on mutating admin requests (in addition to SameSite=Strict)
  const method = getMethod(event).toUpperCase();
  if (!MUTATING_METHODS.has(method)) return;

  const host = (getHeader(event, "x-forwarded-host") || getHeader(event, "host") || "").toLowerCase();
  const origin = getHeader(event, "origin");
  if (origin && host) {
    let originHost = "";
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      throw createError({ statusCode: 403, statusMessage: "Invalid request origin" });
    }
    if (originHost !== host) {
      throw createError({ statusCode: 403, statusMessage: "Cross-origin request blocked" });
    }
  }
});
