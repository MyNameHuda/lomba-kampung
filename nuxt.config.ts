// Nuxt 3 config — port of Next.js 14 config. Differences vs Next:
// - File-based routing under /pages (was /app in Next App Router)
// - API routes under /server/api (was /app/api in Next)
// - Server utilities under /server/utils are auto-imported
// - Tailwind via @nuxtjs/tailwindcss module (was manual PostCSS in Next)
// - `useSession` from h3 replaces iron-session (both use sealed cookies)
import { defineNuxtConfig } from "nuxt/config";

export default defineNuxtConfig({
  compatibilityDate: "2025-01-01",

  // Dev server
  devServer: { port: 3000, host: "0.0.0.0" },

  // Disable Nuxt DevTools floating button (only affects `nuxt dev`).
  // Production builds never include it; this just hides the badge in local dev.
  // Re-enable temporarily for debugging: devtools: { enabled: true }
  devtools: { enabled: false },

  // Prevent Vite 7 pre-transform error on internal `#app-manifest` in `nuxt dev`
  // (this app uses live SSR / API fetches without client-side static app manifests).
  experimental: {
    appManifest: false,
  },

  // Tailwind module — point directly at ~/assets/css/main.css so @nuxtjs/tailwindcss
  // does not inject a second virtual default Tailwind stylesheet.
  modules: ["@nuxtjs/tailwindcss"],
  tailwindcss: {
    cssPath: "~/assets/css/main.css",
  },

  // App-level metadata
  app: {
    head: {
      title: "Lomba Kampung",
      htmlAttrs: { lang: "id" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" },
        { name: "description", content: "Manajemen Perlombaan 17 Agustus Tingkat Kampung" },
        { name: "theme-color", content: "#0B4F3A" },
      ],
      link: [
        { rel: "icon", type: "image/webp", href: "/logo.webp" },
        { rel: "apple-touch-icon", href: "/logo.webp" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
        },
        { rel: "preconnect", href: "https://cdnjs.cloudflare.com", crossorigin: "" },
        {
          rel: "stylesheet",
          href: "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
        },
      ],
    },
  },

  // Runtime config — public + private
  // Public keys are exposed to client; private only to server.
  // The app reads these via process.env.NUXT_* directly (see server/utils/db/client.ts
  // and server/utils/auth.ts) so the values here are mainly for Nuxt's own
  // env-mapping. Keep the keys present so `nuxt prepare` doesn't complain.
  runtimeConfig: {
    // Server-only — sourced from NUXT_* env vars
    sessionPassword: "", // NUXT_SESSION_PASSWORD — min 32 chars (required in prod)
    databaseUrl: "", // NUXT_DATABASE_URL — Supabase pooler (port 6543) for Vercel
    public: {
      appName: "Lomba Kampung",
    },
  },

  // Vercel deployment:
  //   - Set NITRO_PRESET=vercel in Vercel env (or run `nuxt build` locally
  //     with the vercel preset to generate .vercel/output).
  //   - Add to Vercel project env: NUXT_DATABASE_URL, NUXT_SESSION_PASSWORD.
  //   - pg.Pool uses max=1 per Vercel instance to stay under Supabase
  //     free plan's 15-conn pooler limit.
  //
  // (nitro config — defaults are fine; uncomment to tweak)
  // Hardcode Vercel preset here. Setting via NITRO_PRESET env var alone
  // is fragile (BOM chars in some shells can corrupt the preset name during
  // build), and Vercel is the only deploy target for this project, so we
  // bake it in. If you ever deploy elsewhere, comment this out + set the
  // env var.
  nitro: { preset: "vercel" },

  // Route rules — public pages are NOT cached at the HTML level. Per-lomba
  // counts and the public peserta list change every time admin approves or
  // adds a peserta, and a stale "7 Peserta" badge is a much worse UX than
  // a 100-300ms SSR roundtrip on repeat visits. With sin1 region the
  // function cold start is ~1s and warm is ~100-300ms, which is acceptable
  // for a low-traffic event app.
  //
  // The /api/public/* paths are intentionally NOT cached because the admin UI
  // re-fetches them on every interaction and the cached HTML would be stale.
  // API endpoints set their own Cache-Control: public, s-maxage=N headers
  // (30s for public lists, 30s for lomba detail) to absorb client-side
  // repeat requests within a short window.
  routeRules: {
    "/": { swr: 0 },
    "/lomba/**": { swr: 0 },
  },

  // TypeScript strict mode (matches Next TS config)
  typescript: {
    strict: true,
    typeCheck: false, // skip in build for speed; run `vue-tsc --noEmit` for full check
  },

  // Vite: tweak for Windows path quirks
  vite: {
    define: { __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false" },
  },

  // Backward-compat redirect: /lomba/:id/daftar -> /lomba/daftar/:id
  // Implemented in server/middleware/old-daftar-redirect.ts because the
  // routeRules function form doesn't auto-substitute :id in Nitro
  // (Location header becomes "/" instead of the substituted path).
  // The middleware also handles the old "/lomba/:id/daftar/sukes" typo.
});
