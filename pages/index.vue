<script setup lang="ts">
// Public home — festive Merdeka landing & lomba directory with instant search,
// accessible category filter chips, sort controls, loading skeleton, and error retry.
import type { LombaSlim, KategoriSlim } from "~/utils/types";
import { KAT_ICON, DEFAULT_KAT_ICON } from "~/utils/constants";
import { activeChipStyle } from "~/utils/color";
import {
  formatTanggalLomba,
  lombaTimeStatus,
  displayKategoriName,
  groupKategoriByPublicName,
  type LombaTimeStatus,
} from "~/utils/format";

const { data, pending, error, refresh } = await useFetch<{
  lomba: LombaSlim[];
  kategori: KategoriSlim[];
  cfg: { appName: string; kampungName: string; tahunAktif: string };
}>("/api/public/home");

const lomba = computed<LombaSlim[]>(() => (data.value?.lomba ?? []) as LombaSlim[]);
const kats = computed<KategoriSlim[]>(() => (data.value?.kategori ?? []) as KategoriSlim[]);
const cfg = computed(() => data.value?.cfg);

useHead(() => ({
  title: cfg.value?.appName || "Lomba Kampung",
}));

// Checked client-side so /api/public/home stays 100% CDN-cacheable
const isAdmin = ref(false);
onMounted(async () => {
  try {
    const res = await $fetch<{ isAdmin: boolean }>("/api/admin/check-session", {
      credentials: "include",
    });
    isAdmin.value = !!res?.isAdmin;
  } catch {
    isAdmin.value = false;
  }
});

// Persist filter state across back-navigation from /lomba/[id]
const activeKat = useState<string | null>("public:home:kat", () => null);
const search = useState<string>("public:home:search", () => "");
const sortBy = useState<"default" | "date-asc" | "date-desc">("public:home:sort", () => "default");

const katMap = computed(() => new Map<string, KategoriSlim>(kats.value.map((k) => [k.id, k] as const)));

const countByPublicName = computed(() => {
  const m = new Map<string, number>();
  for (const l of lomba.value) {
    const eligible = Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [];
    const names = new Set<string>();
    for (const kid of eligible) {
      names.add(displayKategoriName(kid, katMap.value.get(kid)));
    }
    for (const n of names) {
      m.set(n, (m.get(n) ?? 0) + 1);
    }
  }
  return m;
});

const availablePublicKats = computed(() => {
  const seen = new Set<string>();
  const out: { publicName: string; sample: KategoriSlim }[] = [];
  for (const k of kats.value) {
    const publicName = displayKategoriName(k.id, k);
    if (seen.has(publicName)) continue;
    seen.add(publicName);
    if ((countByPublicName.value.get(publicName) ?? 0) > 0) {
      out.push({ publicName, sample: k });
    }
  }
  return out;
});

function earliestJadwalTs(l: LombaSlim): number | null {
  const withTanggal = (Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [])
    .map((kid) => l.jadwalByKategori?.[kid]?.tanggal)
    .filter((t): t is number => typeof t === "number" && t > 0);
  if (withTanggal.length === 0) return null;
  return Math.min(...withTanggal);
}

const visibleLomba = computed(() => {
  const q = search.value.trim().toLowerCase();
  const filtered = lomba.value.filter((l) => {
    const eligible = Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [];
    if (activeKat.value) {
      const hasMatch = eligible.some(
        (kid) => displayKategoriName(kid, katMap.value.get(kid)) === activeKat.value
      );
      if (!hasMatch) return false;
    }
    if (q) {
      const inName = l.nama.toLowerCase().includes(q);
      const inDesc = (l.deskripsi || "").toLowerCase().includes(q);
      const inKat = eligible.some((kid) =>
        displayKategoriName(kid, katMap.value.get(kid)).toLowerCase().includes(q)
      );
      if (!inName && !inDesc && !inKat) return false;
    }
    return true;
  });
  if (sortBy.value === "default") return filtered;
  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const ta = earliestJadwalTs(a);
    const tb = earliestJadwalTs(b);
    if (ta == null && tb == null) return 0;
    if (ta == null) return 1;
    if (tb == null) return -1;
    return sortBy.value === "date-asc" ? ta - tb : tb - ta;
  });
  return sorted;
});

const isFiltered = computed(
  () => search.value.trim() !== "" || activeKat.value !== null || sortBy.value !== "default"
);

function resetFilters() {
  search.value = "";
  activeKat.value = null;
  sortBy.value = "default";
}

const totalPeserta = computed(() => lomba.value.reduce((s, l) => s + (l.count ?? 0), 0));

const TIME_STATUS_BADGE: Record<LombaTimeStatus, { label: string; cls: string }> = {
  "akan-datang": { label: "Akan Datang", cls: "pill pill-soon" },
  "sedang-berlangsung": { label: "Berlangsung", cls: "pill pill-live" },
  "lewat-jadwal": { label: "Lewat", cls: "pill pill-past" },
  "belum-dijadwalkan": { label: "Belum Mulai", cls: "pill pill-not-started" },
};

function timeStatusBadge(l: LombaSlim) {
  if (l.status === "selesai") {
    return { label: "Selesai", cls: "pill pill-success" };
  }
  const ts = lombaTimeStatus(l.jadwalByKategori, l.kategoriEligible);
  if (ts === "belum-dijadwalkan" && (l.count ?? 0) > 0) {
    return { label: "Kualifikasi", cls: "pill pill-live" };
  }
  return TIME_STATUS_BADGE[ts];
}

function earliestJadwal(l: LombaSlim, kategoriIds: string[]) {
  const withTanggal = kategoriIds
    .map((kid) => l.jadwalByKategori?.[kid])
    .filter((j): j is { kategoriId: string; tanggal: number; jam: string | null } => !!j && j.tanggal != null);
  return withTanggal.reduce<{ kategoriId: string; tanggal: number; jam: string | null } | null>(
    (min, j) => (min == null || j.tanggal < min.tanggal ? j : min),
    null
  );
}
</script>

<template>
  <div class="mobile-page">
    <!-- Sticky Merah Putih Header -->
    <header class="app-header">
      <div class="header-content header-content-wide">
        <NuxtLink to="/" class="logo flex-1 min-w-0 no-underline text-white">
          <img
            src="/logo.webp"
            alt="Logo IPPeKa"
            width="30"
            height="30"
            class="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover bg-white/15 ring-1 ring-white/30 flex-shrink-0"
          />
          <span class="truncate min-w-0 font-extrabold tracking-tight">{{ cfg?.appName || "Lomba Kampung" }}</span>
        </NuxtLink>
        <NuxtLink
          v-if="isAdmin"
          to="/admin"
          class="ml-auto inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-xs sm:text-sm font-bold bg-white/20 hover:bg-white/30 border border-white/25 text-white no-underline transition-colors flex-shrink-0"
        >
          <i class="fas fa-gauge-high" aria-hidden="true" />
          <span>Dashboard</span>
        </NuxtLink>
        <NuxtLink
          v-else
          to="/admin/login"
          class="ml-auto inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-full text-xs font-bold bg-white/12 hover:bg-white/25 border border-white/20 text-white no-underline transition-colors flex-shrink-0"
          title="Login Panitia / Admin"
          aria-label="Login Admin"
        >
          <i class="fas fa-user-shield text-sm" aria-hidden="true" />
          <span class="hidden sm:inline">Panitia</span>
        </NuxtLink>
      </div>
    </header>

    <!-- Festive Merdeka Hero -->
    <section class="hero-festive">
      <div class="max-w-[760px] mx-auto relative z-[1]">
        <div class="hero-pill mb-2.5">
          <IndonesiaFlag />
          <span>{{ cfg?.tahunAktif || "HUT RI ke-81 (2026)" }}</span>
        </div>
        <h1>Perlombaan 17 Agustus</h1>
        <p>{{ cfg?.kampungName || "Kampung Kadu Jaya" }}</p>
        <div class="mt-4 flex items-center justify-center gap-2.5 text-xs font-bold flex-wrap">
          <span class="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3.5 py-1.5 rounded-full border border-white/25 tabular-nums">
            <i class="fas fa-trophy text-[#FDE047]" aria-hidden="true" />
            <span>{{ lomba.length }} lomba</span>
          </span>
          <span class="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3.5 py-1.5 rounded-full border border-white/25 tabular-nums">
            <i class="fas fa-users text-[#FDE047]" aria-hidden="true" />
            <span>{{ totalPeserta }} pendaftar</span>
          </span>
        </div>
      </div>
    </section>

    <main class="app-content w-full lg:max-w-[1100px] mx-auto">
      <!-- Compact single-row "Cara Ikut" ribbon (keeps lomba cards above the fold!) -->
      <div
        v-if="!isFiltered && !error"
        class="bg-white/90 backdrop-blur border border-[#F2DADA] rounded-2xl px-3.5 py-3 sm:px-5 sm:py-3.5 mb-5 shadow-sm"
      >
        <div class="grid grid-cols-3 gap-2 sm:gap-4 items-center">
          <div class="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-center sm:text-left">
            <span class="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm">1</span>
            <span class="text-[11px] sm:text-xs font-bold text-[#1F2937] leading-tight">Pilih lomba</span>
          </div>
          <div class="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-center sm:text-left border-x border-[#F3E2E2] px-2">
            <span class="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm">2</span>
            <span class="text-[11px] sm:text-xs font-bold text-[#1F2937] leading-tight">Isi form cepat</span>
          </div>
          <div class="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-center sm:text-left">
            <span class="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm">3</span>
            <span class="text-[11px] sm:text-xs font-bold text-[#1F2937] leading-tight">Siap berlomba!</span>
          </div>
        </div>
      </div>

      <!-- Error State -->
      <StateError
        v-if="error"
        title="Gagal Memuat Daftar Lomba"
        message="Tidak dapat mengambil daftar lomba saat ini. Periksa koneksi internet Anda lalu coba lagi."
        :retrying="pending"
        @retry="() => refresh()"
      />

      <!-- Loading Skeleton -->
      <template v-else-if="pending && !data">
        <div class="h-11 shimmer-box mb-3" />
        <div class="flex gap-2 mb-5">
          <div v-for="n in 4" :key="n" class="h-10 w-24 shimmer-box rounded-full" />
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div v-for="n in 4" :key="n" class="bg-white border border-[#E6E9EF] rounded-2xl p-4 flex gap-3.5">
            <div class="w-14 h-14 shimmer-box rounded-xl flex-shrink-0" />
            <div class="flex-1 space-y-2.5">
              <div class="h-4 w-2/3 shimmer-box" />
              <div class="h-3 w-full shimmer-box" />
              <div class="h-6 w-1/2 shimmer-box rounded-full" />
            </div>
          </div>
        </div>
      </template>

      <template v-else>
        <h2 class="sr-only">Daftar Perlombaan</h2>

        <!-- Unified Search + Sort toolbar -->
        <div class="flex flex-col md:flex-row md:items-center gap-2.5 mb-3">
          <div class="search-festive flex-1">
            <i class="fas fa-search search-icon" aria-hidden="true" />
            <input
              v-model="search"
              type="search"
              placeholder="Cari lomba atau kategori..."
              aria-label="Cari lomba, deskripsi, atau kategori"
            />
            <button
              v-if="search"
              type="button"
              aria-label="Bersihkan pencarian"
              class="search-clear"
              @click="search = ''"
            >
              <i class="fas fa-xmark text-xs" aria-hidden="true" />
            </button>
          </div>

          <div
            class="flex items-center gap-2 flex-wrap flex-shrink-0"
            role="group"
            aria-label="Urutkan daftar lomba"
          >
            <span class="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider">Urutkan</span>
            <div class="inline-flex rounded-xl border border-[#D8DDE6] bg-white p-0.5 shadow-sm">
              <button
                type="button"
                :aria-pressed="sortBy === 'default'"
                :class="[
                  'px-3 py-2 rounded-[9px] text-xs font-bold transition-colors min-h-[36px] inline-flex items-center gap-1.5',
                  sortBy === 'default' ? 'bg-primary text-white shadow-sm' : 'text-[#4B5563] hover:text-primary',
                ]"
                @click="sortBy = 'default'"
              >
                <i class="fas fa-layer-group text-[10px]" aria-hidden="true" />
                <span>Default</span>
              </button>
              <button
                type="button"
                :aria-pressed="sortBy === 'date-asc'"
                :class="[
                  'px-3 py-2 rounded-[9px] text-xs font-bold transition-colors min-h-[36px] inline-flex items-center gap-1.5',
                  sortBy === 'date-asc' ? 'bg-primary text-white shadow-sm' : 'text-[#4B5563] hover:text-primary',
                ]"
                @click="sortBy = 'date-asc'"
              >
                <i class="far fa-calendar-alt text-[10px]" aria-hidden="true" />
                <span>Terdekat</span>
              </button>
              <button
                type="button"
                :aria-pressed="sortBy === 'date-desc'"
                :class="[
                  'px-3 py-2 rounded-[9px] text-xs font-bold transition-colors min-h-[36px] inline-flex items-center gap-1.5',
                  sortBy === 'date-desc' ? 'bg-primary text-white shadow-sm' : 'text-[#4B5563] hover:text-primary',
                ]"
                @click="sortBy = 'date-desc'"
              >
                <i class="far fa-calendar-alt text-[10px]" aria-hidden="true" />
                <span>Terjauh</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Category Filter Chips (scrollbar-free, WCAG AA active contrast) -->
        <div class="relative mb-5">
          <div
            class="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar"
            role="group"
            aria-label="Filter kategori lomba"
          >
            <div class="flex gap-2 min-w-max py-1">
              <button
                type="button"
                :aria-pressed="activeKat === null"
                :class="['chip', { active: activeKat === null }]"
                @click="activeKat = null"
              >
                <i class="fas fa-trophy text-[11px]" aria-hidden="true" />
                <span>Semua ({{ lomba.length }})</span>
              </button>
              <button
                v-for="{ publicName, sample: k } in availablePublicKats"
                :key="publicName"
                type="button"
                :aria-pressed="activeKat === publicName"
                :class="['chip', { active: activeKat === publicName }]"
                :style="activeKat === publicName ? activeChipStyle(k) : {}"
                @click="activeKat = activeKat === publicName ? null : publicName"
              >
                <span aria-hidden="true">{{ KAT_ICON[k.icon || 'fa-user'] || DEFAULT_KAT_ICON }}</span>
                <span>{{ publicName }} ({{ countByPublicName.get(publicName) ?? 0 }})</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Active Filter Summary Bar -->
        <div
          v-if="isFiltered"
          aria-live="polite"
          class="flex items-center justify-between gap-2 text-xs text-[#4B5563] bg-white/85 border border-[#E6E9EF] rounded-xl px-3.5 py-2 mb-4"
        >
          <span>
            Menampilkan <strong class="text-[#111827]">{{ visibleLomba.length }}</strong> dari {{ lomba.length }} lomba
            <span v-if="activeKat"> · kategori <strong class="text-[#111827]">{{ activeKat }}</strong></span>
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-primary hover:bg-[#FEF2F2] font-bold transition-colors cursor-pointer"
            @click="resetFilters"
          >
            <i class="fas fa-rotate-left text-[10px]" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <!-- Empty States -->
        <div v-if="lomba.length === 0" class="empty-state">
          <span class="empty-emoji" aria-hidden="true">🎪</span>
          <div class="empty-title">Belum ada lomba yang diumumkan</div>
          <p class="empty-text">Panitia sedang menyiapkan daftar perlombaan 17 Agustus. Cek lagi sebentar lagi ya!</p>
        </div>
        <div v-else-if="visibleLomba.length === 0" class="empty-state">
          <span class="empty-emoji" aria-hidden="true">🔍</span>
          <div class="empty-title">Tidak ada lomba yang cocok</div>
          <p class="empty-text">Coba kata kunci lain atau pilih kategori "Semua".</p>
          <button type="button" class="btn btn-secondary btn-sm mt-4" @click="resetFilters">
            <i class="fas fa-rotate-left" aria-hidden="true" />
            <span>Reset filter</span>
          </button>
        </div>

        <!-- Lomba Cards Grid -->
        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <NuxtLink
            v-for="l in visibleLomba"
            :key="l.id"
            :to="`/lomba/${l.id}`"
            class="lomba-card group"
          >
            <div class="flex items-start gap-3.5 flex-1">
              <div class="lomba-icon" aria-hidden="true">{{ l.emoji }}</div>
              <div class="lomba-info flex flex-col gap-2 min-w-0 flex-1">
                <div class="flex items-start justify-between gap-2">
                  <h3 class="min-w-0 break-words group-hover:text-primary transition-colors">{{ l.nama }}</h3>
                  <div class="flex items-center gap-1 flex-shrink-0 flex-wrap justify-end">
                    <span v-if="timeStatusBadge(l)" :class="timeStatusBadge(l)!.cls">
                      {{ timeStatusBadge(l)!.label }}
                    </span>
                    <span v-if="l.pendaftaranDibuka === false" class="pill pill-closed">
                      <i class="fas fa-lock text-[9px]" aria-hidden="true" />
                      <span>Tutup</span>
                    </span>
                  </div>
                </div>

                <p v-if="l.deskripsi" class="text-xs text-[#4B5563] line-clamp-2 leading-relaxed break-words">
                  {{ l.deskripsi }}
                </p>

                <!-- Categories + Schedule -->
                <div
                  v-if="Array.isArray(l.kategoriEligible) && l.kategoriEligible.length > 0"
                  class="flex flex-wrap gap-1.5 pt-0.5"
                >
                  <div
                    v-for="{ publicName, kategoriIds } in groupKategoriByPublicName(
                      l.kategoriEligible.filter((kid) => !!katMap.get(kid)),
                      katMap as unknown as Map<string, { nama: string }>
                    )"
                    :key="publicName"
                    class="inline-flex items-center gap-1.5 bg-[#F9FAFB] border border-[#EEF0F4] rounded-full pr-2.5 py-0.5 pl-0.5"
                  >
                    <KatTag
                      size="sm"
                      :nama="publicName"
                      :color-bg="katMap.get(kategoriIds[0])?.colorBg"
                      :color-text="katMap.get(kategoriIds[0])?.colorText"
                      :color-border="katMap.get(kategoriIds[0])?.colorBorder"
                    />
                    <span v-if="earliestJadwal(l, kategoriIds)" class="text-[11px] font-semibold text-[#374151] inline-flex items-center gap-1">
                      <i class="far fa-calendar text-[10px] text-primary" aria-hidden="true" />
                      <span>{{ formatTanggalLomba(earliestJadwal(l, kategoriIds)!.tanggal, 'short') }}</span>
                      <span v-if="earliestJadwal(l, kategoriIds)!.jam" class="text-[#6B7280] font-normal">
                        · {{ earliestJadwal(l, kategoriIds)!.jam }}
                      </span>
                    </span>
                    <span v-else class="text-[11px] text-[#6B7280]">Jadwal menyusul</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Card Footer -->
            <div class="pt-2.5 mt-auto border-t border-[#F3F4F6] flex items-center justify-between gap-2">
              <div v-if="(l.count ?? 0) > 0" class="peserta-chip">
                <i class="fas fa-users text-[11px]" aria-hidden="true" />
                <span class="tabular-nums">{{ l.count }} peserta</span>
              </div>
              <div v-else class="inline-flex items-center gap-1.5 text-xs text-[#6B7280]">
                <i class="fas fa-user-plus text-[11px] text-[#9CA3AF]" aria-hidden="true" />
                <span>Jadilah pendaftar pertama</span>
              </div>
              <span class="inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:translate-x-0.5 transition-transform">
                <span>Detail</span>
                <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
              </span>
            </div>
          </NuxtLink>
        </div>

        <p v-if="!isFiltered && lomba.length > 0" class="text-center text-xs text-[#6B7280] mt-6">
          Gratis tanpa login — daftar kapan saja selama pendaftaran dibuka
        </p>
      </template>
    </main>
  </div>
</template>
