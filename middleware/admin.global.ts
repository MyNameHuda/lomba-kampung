// Global route middleware — protects /admin/* routes (except /admin/login).
// Optimization: caches verified auth state for 60s during client-side tab
// switching so navigating between admin pages does not incur a blocking
// serial /api/admin/check-session RTT on every click. SSR / initial page loads
// always verify server-side, and every /api/admin/* endpoint enforces requireAuth().
import { defineNuxtRouteMiddleware, navigateTo, useRequestFetch, useState } from "#imports";

const CLIENT_AUTH_CACHE_MS = 60_000;

export default defineNuxtRouteMiddleware(async (to) => {
  const normalized = to.path.replace(/\/+$/, "") || "/";
  if (!normalized.startsWith("/admin")) return;
  if (normalized === "/admin/login") return;

  const authState = useState<{ ok: boolean; checkedAt: number }>("admin:auth", () => ({
    ok: false,
    checkedAt: 0,
  }));

  // On client-side navigation, trust recent verification within 60s window.
  if (import.meta.client && authState.value.ok && Date.now() - authState.value.checkedAt < CLIENT_AUTH_CACHE_MS) {
    return;
  }

  try {
    const fetchWithCookies = useRequestFetch();
    const res = await fetchWithCookies<{ isAdmin: boolean }>("/api/admin/check-session", {
      method: "GET",
      credentials: "include",
    });
    if (!res?.isAdmin) {
      authState.value = { ok: false, checkedAt: 0 };
      return navigateTo("/admin/login");
    }
    authState.value = { ok: true, checkedAt: Date.now() };
  } catch {
    authState.value = { ok: false, checkedAt: 0 };
    return navigateTo("/admin/login");
  }
});
