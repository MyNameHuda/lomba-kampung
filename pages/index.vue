<script setup lang="ts">
// Public home — Concept B Zamrud Nusantara Edition.
// Floating capsule navbar, asymmetric Bento hero (Zamrud + Vermilion spotlight),
// scheduled agenda timeline, instant search, sort & category filter capsules,
// 3-column magazine competition grid, loading skeleton, and error retry.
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

// Checked client-side so /api/public/home stays CDN-cacheable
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

// Featured spotlight competition for Vermilion Bento Card
const spotlightLomba = computed<LombaSlim | null>(() => {
  const openActive = lomba.value.find((l) => l.status === "aktif" && l.pendaftaranDibuka !== false);
  return openActive || lomba.value[0] || null;
});

// Up to 4 earliest scheduled competitions for Agenda Timeline
const agendaSlots = computed(() => {
  return lomba.value
    .map((l) => {
      const eligible = Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [];
      const j = earliestJadwal(l, eligible);
      const katLabels = Array.from(
        new Set(eligible.map((kid) => displayKategoriName(kid, katMap.value.get(kid))))
      ).slice(0, 3);
      return { lomba: l, jadwal: j, katLabels };
    })
    .filter((item) => item.jadwal !== null)
    .sort((a, b) => a.jadwal!.tanggal - b.jadwal!.tanggal)
    .slice(0, 4);
});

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
    <!-- Floating Capsule Navbar (Desktop) / Crisp Sticky Bar (Mobile) -->
    <header class="sticky top-0 z-30 bg-[#F5F8F6]/90 backdrop-blur-md border-b border-[#D6E2DC] md:border-b-0 md:pt-4 md:px-6">
      <div class="max-w-[1312px] mx-auto px-4 py-3 md:px-6 md:py-3 md:bg-white/95 md:border md:border-[#D6E2DC] md:rounded-full md:shadow-sm flex items-center justify-between gap-3">
        <NuxtLink to="/" class="flex items-center gap-2.5 min-w-0 no-underline text-[#11221C]">
          <img
            src="/logo.webp"
            alt="Logo IPPeKa"
            width="36"
            height="36"
            class="w-9 h-9 rounded-full object-cover ring-1 ring-[#D6E2DC] bg-white flex-shrink-0"
          />
          <div class="min-w-0">
            <div class="font-semibold text-sm sm:text-[15px] tracking-tight text-[#11221C] leading-tight truncate">
              {{ cfg?.appName || "Lomba Kampung" }}
            </div>
            <div class="text-[11px] font-medium text-[#5A6E66] leading-tight truncate">
              {{ cfg?.kampungName || "Kampung Kadu Jaya" }}
            </div>
          </div>
        </NuxtLink>

        <!-- Desktop Center Nav Links -->
        <nav class="hidden md:flex items-center gap-6 text-[13px] font-medium text-[#475B53]" aria-label="Navigasi publik">
          <a href="#daftar-lomba" class="text-[#0B4F3A] font-semibold no-underline hover:text-[#063325] transition-colors">
            Beranda Lomba
          </a>
          <a
            v-if="agendaSlots.length > 0"
            href="#agenda-lomba"
            class="no-underline hover:text-[#0B4F3A] transition-colors"
          >
            Agenda Lomba
          </a>
          <NuxtLink to="/pendaftaran/sukses" class="no-underline hover:text-[#0B4F3A] transition-colors">
            Cek Kartu Peserta
          </NuxtLink>
        </nav>

        <!-- Right Admin Portal CTA -->
        <NuxtLink
          v-if="isAdmin"
          to="/admin"
          class="btn btn-emerald btn-sm no-underline flex-shrink-0"
        >
          <i class="fas fa-gauge-high text-[11px]" aria-hidden="true" />
          <span>Dashboard</span>
        </NuxtLink>
        <NuxtLink
          v-else
          to="/admin/login"
          class="btn btn-emerald btn-sm no-underline flex-shrink-0"
          title="Login Panitia / Admin"
          aria-label="Portal Panitia"
        >
          <i class="fas fa-user-shield text-[11px]" aria-hidden="true" />
          <span>Portal Panitia</span>
        </NuxtLink>
      </div>
    </header>

    <main class="app-content w-full space-y-5 md:space-y-6">
      <!-- Asymmetric Bento Hero (Concept B Signature) -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-5">
        <!-- Left Zamrud Hero Card -->
        <div class="lg:col-span-8 rounded-[24px] bg-[#0B4F3A] text-white p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-5 shadow-sm">
          <div class="space-y-4">
            <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F4B63D] text-[#11221C] text-xs font-semibold tracking-wide">
              <IndonesiaFlag />
              <span>{{ cfg?.tahunAktif || "HUT RI ke-81 (2026)" }} · {{ cfg?.kampungName || "Kampung Kadu Jaya" }}</span>
            </div>
            <h1 class="text-2xl sm:text-3xl lg:text-[36px] font-semibold tracking-[-0.025em] leading-[1.15] text-white max-w-[620px]">
              Merayakan Semangat Kemerdekaan Bersama Seluruh Warga
            </h1>
            <p class="text-sm sm:text-[15px] text-[#D1FAE5] leading-relaxed max-w-[560px]">
              Temukan rangkaian perlombaan 17 Agustus untuk semua kategori usia. Daftar online gratis tanpa akun dan simpan kartu peserta digital seketika.
            </p>
          </div>

          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <a href="#daftar-lomba" class="btn btn-primary no-underline justify-center">
              <span>Jelajahi {{ lomba.length }} Lomba</span>
              <i class="fas fa-arrow-right text-xs" aria-hidden="true" />
            </a>
            <NuxtLink
              to="/pendaftaran/sukses"
              class="btn no-underline justify-center bg-[#063325] text-white border border-white/20 hover:bg-[#04241a]"
            >
              <i class="fas fa-ticket text-xs text-[#F4B63D]" aria-hidden="true" />
              <span>Cek Bukti Pendaftaran</span>
            </NuxtLink>
          </div>
        </div>

        <!-- Right Bento Stack: Vermilion Spotlight + 2 Mini KPIs -->
        <div class="lg:col-span-4 flex flex-col gap-4">
          <!-- Vermilion Spotlight Card -->
          <div
            v-if="spotlightLomba"
            class="rounded-[24px] bg-[#C8321A] text-white p-5 sm:p-6 flex flex-col justify-between gap-4 flex-1 shadow-sm"
          >
            <div class="space-y-1.5">
              <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-white flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-[#F4B63D]" aria-hidden="true" />
                <span>
                  {{ spotlightLomba.pendaftaranDibuka !== false && spotlightLomba.status === 'aktif' ? 'Pendaftaran Dibuka' : 'Sorotan Lomba' }}
                </span>
              </div>
              <div class="flex items-center gap-2.5">
                <span class="text-2xl leading-none" aria-hidden="true">{{ spotlightLomba.emoji }}</span>
                <h2 class="text-xl sm:text-2xl font-semibold tracking-tight text-white leading-tight truncate">
                  {{ spotlightLomba.nama }}
                </h2>
              </div>
              <p class="text-xs text-white/95 leading-relaxed">
                {{ spotlightLomba.count ?? 0 }} peserta terverifikasi
                <template v-if="earliestJadwal(spotlightLomba, spotlightLomba.kategoriEligible || [])">
                  · {{ formatTanggalLomba(earliestJadwal(spotlightLomba, spotlightLomba.kategoriEligible || [])!.tanggal, 'short') }}
                  <span v-if="earliestJadwal(spotlightLomba, spotlightLomba.kategoriEligible || [])!.jam">
                    ({{ earliestJadwal(spotlightLomba, spotlightLomba.kategoriEligible || [])!.jam }} WIB)
                  </span>
                </template>
              </p>
            </div>

            <NuxtLink
              :to="spotlightLomba.pendaftaranDibuka !== false && spotlightLomba.status === 'aktif' ? `/lomba/daftar/${spotlightLomba.id}` : `/lomba/${spotlightLomba.id}`"
              class="btn btn-sm bg-white text-[#C8321A] hover:bg-[#FDF0EC] no-underline w-full justify-center"
            >
              <span>
                {{ spotlightLomba.pendaftaranDibuka !== false && spotlightLomba.status === 'aktif' ? `Daftar ${spotlightLomba.nama}` : 'Lihat Detail Lomba' }}
              </span>
              <i class="fas fa-arrow-right text-[11px]" aria-hidden="true" />
            </NuxtLink>
          </div>

          <!-- 2-Column Mini KPI Bento -->
          <div class="grid grid-cols-2 gap-3.5">
            <div class="rounded-[20px] bg-[#E3F2EC] border border-[#B4DCCB] p-4 sm:p-5">
              <div class="text-2xl font-semibold tracking-tight text-[#0B4F3A] tabular-nums leading-none">
                {{ lomba.length }} Lomba
              </div>
              <div class="text-xs text-[#475B53] mt-1.5">
                {{ availablePublicKats.length }} kategori usia
              </div>
            </div>
            <div class="rounded-[20px] bg-[#FEF6E4] border border-[#F4D58D] p-4 sm:p-5">
              <div class="text-2xl font-semibold tracking-tight text-[#9A5804] tabular-nums leading-none">
                {{ totalPeserta }} Warga
              </div>
              <div class="text-xs text-[#475B53] mt-1.5">
                Peserta terverifikasi
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Scheduled Agenda Timeline (or 3-Step Quick Guide when no schedule dates exist) -->
      <section
        v-if="!isFiltered && !error && !pending"
        id="agenda-lomba"
        class="bg-white border border-[#D6E2DC] rounded-[20px] p-4 sm:p-5 shadow-sm"
      >
        <template v-if="agendaSlots.length > 0">
          <div class="flex items-center justify-between gap-2 mb-3.5 flex-wrap">
            <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0B4F3A]">
              Rangkaian Agenda Perlombaan
            </div>
            <div class="text-xs text-[#5A6E66]">
              Gratis tanpa login · Pilih cabang di bawah untuk mendaftar
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <NuxtLink
              v-for="(slot, idx) in agendaSlots"
              :key="slot.lomba.id"
              :to="`/lomba/${slot.lomba.id}`"
              class="rounded-2xl p-3.5 border transition-all no-underline block"
              :class="
                idx === 0
                  ? 'bg-[#FDF0EC]/70 border-[#F2C4B8] hover:border-[#C8321A]'
                  : 'bg-[#F5F8F6] border-[#D6E2DC] hover:border-[#0B4F3A]'
              "
            >
              <div
                class="text-[11px] font-semibold uppercase tracking-wide mb-1"
                :class="idx === 0 ? 'text-[#C8321A]' : 'text-[#0B4F3A]'"
              >
                {{ formatTanggalLomba(slot.jadwal!.tanggal, 'short') }}
                <span v-if="slot.jadwal!.jam"> · {{ slot.jadwal!.jam }} WIB</span>
              </div>
              <div class="text-sm font-semibold text-[#11221C] truncate">
                {{ slot.lomba.nama }}
              </div>
              <div class="text-xs text-[#5A6E66] mt-0.5 truncate">
                {{ slot.katLabels.join(", ") || "Terbuka untuk warga" }}
              </div>
            </NuxtLink>
          </div>
        </template>

        <template v-else>
          <div class="grid grid-cols-3 gap-2 sm:gap-4 items-center">
            <div class="flex flex-col sm:flex-row items-center justify-center gap-2 text-center sm:text-left">
              <span class="w-7 h-7 rounded-full bg-[#0B4F3A] text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">1</span>
              <span class="text-xs font-semibold text-[#11221C] leading-tight">Pilih lomba</span>
            </div>
            <div class="flex flex-col sm:flex-row items-center justify-center gap-2 text-center sm:text-left border-x border-[#D6E2DC] px-2">
              <span class="w-7 h-7 rounded-full bg-[#0B4F3A] text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">2</span>
              <span class="text-xs font-semibold text-[#11221C] leading-tight">Isi form cepat</span>
            </div>
            <div class="flex flex-col sm:flex-row items-center justify-center gap-2 text-center sm:text-left">
              <span class="w-7 h-7 rounded-full bg-[#0B4F3A] text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">3</span>
              <span class="text-xs font-semibold text-[#11221C] leading-tight">Simpan kartu PNG</span>
            </div>
          </div>
        </template>
      </section>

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
        <div class="h-11 shimmer-box rounded-full mb-3" />
        <div class="flex gap-2 mb-5">
          <div v-for="n in 4" :key="n" class="h-9 w-24 shimmer-box rounded-full" />
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div v-for="n in 6" :key="n" class="bg-white border border-[#D6E2DC] rounded-[20px] p-5 space-y-3">
            <div class="w-12 h-12 shimmer-box rounded-2xl" />
            <div class="h-4 w-2/3 shimmer-box" />
            <div class="h-3 w-full shimmer-box" />
            <div class="h-6 w-1/2 shimmer-box rounded-full" />
          </div>
        </div>
      </template>

      <section v-else id="daftar-lomba" class="scroll-mt-24 space-y-4">
        <h2 class="sr-only">Daftar Perlombaan</h2>

        <!-- Unified Search + Sort + Filter Capsules -->
        <div class="flex flex-col lg:flex-row lg:items-center gap-3">
          <div class="search-festive flex-1">
            <i class="fas fa-search search-icon" aria-hidden="true" />
            <input
              v-model="search"
              type="search"
              placeholder="Cari nama lomba, kategori, atau jadwal..."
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
            <span class="text-[11px] font-semibold text-[#5A6E66] uppercase tracking-wider">Urutkan</span>
            <div class="inline-flex rounded-full border border-[#D6E2DC] bg-white p-1">
              <button
                type="button"
                :aria-pressed="sortBy === 'default'"
                :class="[
                  'px-3 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5',
                  sortBy === 'default' ? 'bg-[#0B4F3A] text-white' : 'text-[#475B53] hover:text-[#0B4F3A]',
                ]"
                @click="sortBy = 'default'"
              >
                <span>Default</span>
              </button>
              <button
                type="button"
                :aria-pressed="sortBy === 'date-asc'"
                :class="[
                  'px-3 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5',
                  sortBy === 'date-asc' ? 'bg-[#0B4F3A] text-white' : 'text-[#475B53] hover:text-[#0B4F3A]',
                ]"
                @click="sortBy = 'date-asc'"
              >
                <span>Terdekat</span>
              </button>
              <button
                type="button"
                :aria-pressed="sortBy === 'date-desc'"
                :class="[
                  'px-3 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5',
                  sortBy === 'date-desc' ? 'bg-[#0B4F3A] text-white' : 'text-[#475B53] hover:text-[#0B4F3A]',
                ]"
                @click="sortBy = 'date-desc'"
              >
                <span>Terjauh</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Category Filter Chips -->
        <div
          class="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar"
          role="group"
          aria-label="Filter kategori lomba"
        >
          <div class="flex gap-2 min-w-max py-0.5">
            <button
              type="button"
              :aria-pressed="activeKat === null"
              :class="['chip', { active: activeKat === null }]"
              @click="activeKat = null"
            >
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

        <!-- Active Filter Summary Bar -->
        <div
          v-if="isFiltered"
          aria-live="polite"
          class="flex items-center justify-between gap-2 text-xs text-[#475B53] bg-white border border-[#D6E2DC] rounded-2xl px-4 py-2.5"
        >
          <span>
            Menampilkan <strong class="text-[#11221C]">{{ visibleLomba.length }}</strong> dari {{ lomba.length }} lomba
            <span v-if="activeKat"> · kategori <strong class="text-[#11221C]">{{ activeKat }}</strong></span>
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF0EC] text-[#C8321A] hover:bg-[#FBE2DA] font-semibold transition-colors cursor-pointer"
            @click="resetFilters"
          >
            <i class="fas fa-rotate-left text-[10px]" aria-hidden="true" />
            <span>Reset Filter</span>
          </button>
        </div>

        <!-- Empty States -->
        <div v-if="lomba.length === 0" class="empty-state">
          <span class="empty-emoji" aria-hidden="true">🎪</span>
          <div class="empty-title">Belum ada lomba yang diumumkan</div>
          <p class="empty-text">Panitia sedang menyiapkan daftar perlombaan 17 Agustus. Cek kembali sebentar lagi.</p>
        </div>
        <div v-else-if="visibleLomba.length === 0" class="empty-state">
          <span class="empty-emoji" aria-hidden="true">🔍</span>
          <div class="empty-title">Tidak ada lomba yang cocok</div>
          <p class="empty-text">Coba kata kunci lain atau pilih kategori "Semua".</p>
          <button type="button" class="btn btn-secondary btn-sm mt-4" @click="resetFilters">
            <i class="fas fa-rotate-left" aria-hidden="true" />
            <span>Reset Filter</span>
          </button>
        </div>

        <!-- 3-Column Magazine Competition Grid (Concept B Signature) -->
        <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          <NuxtLink
            v-for="l in visibleLomba"
            :key="l.id"
            :to="`/lomba/${l.id}`"
            class="lomba-card group"
          >
            <!-- Top Row: Emblem + Status Badges -->
            <div class="flex items-start justify-between gap-2">
              <div class="lomba-icon" aria-hidden="true">{{ l.emoji }}</div>
              <div class="flex items-center gap-1.5 flex-wrap justify-end">
                <span v-if="timeStatusBadge(l)" :class="timeStatusBadge(l)!.cls">
                  <span class="w-1.5 h-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
                  <span>{{ timeStatusBadge(l)!.label }}</span>
                </span>
                <span v-if="l.pendaftaranDibuka === false" class="pill pill-closed">
                  <i class="fas fa-lock text-[9px]" aria-hidden="true" />
                  <span>Tutup</span>
                </span>
              </div>
            </div>

            <!-- Title & Description -->
            <div class="lomba-info flex flex-col gap-2 flex-1">
              <h3 class="text-lg font-semibold text-[#11221C] group-hover:text-[#0B4F3A] transition-colors break-words">
                {{ l.nama }}
              </h3>
              <p v-if="l.deskripsi" class="text-xs text-[#475B53] line-clamp-2 leading-relaxed break-words">
                {{ l.deskripsi }}
              </p>

              <!-- Categories + Earliest Schedule -->
              <div
                v-if="Array.isArray(l.kategoriEligible) && l.kategoriEligible.length > 0"
                class="flex flex-wrap gap-1.5 pt-1"
              >
                <div
                  v-for="{ publicName, kategoriIds } in groupKategoriByPublicName(
                    l.kategoriEligible.filter((kid) => !!katMap.get(kid)),
                    katMap as unknown as Map<string, { nama: string }>
                  )"
                  :key="publicName"
                  class="inline-flex items-center gap-1.5 bg-[#F5F8F6] border border-[#D6E2DC] rounded-full pr-2.5 py-0.5 pl-0.5"
                >
                  <KatTag
                    size="sm"
                    :nama="publicName"
                    :color-bg="katMap.get(kategoriIds[0])?.colorBg"
                    :color-text="katMap.get(kategoriIds[0])?.colorText"
                    :color-border="katMap.get(kategoriIds[0])?.colorBorder"
                  />
                  <span v-if="earliestJadwal(l, kategoriIds)" class="text-[11px] font-medium text-[#475B53] inline-flex items-center gap-1">
                    <span>{{ formatTanggalLomba(earliestJadwal(l, kategoriIds)!.tanggal, 'short') }}</span>
                    <span v-if="earliestJadwal(l, kategoriIds)!.jam" class="text-[#5A6E66]">
                      · {{ earliestJadwal(l, kategoriIds)!.jam }}
                    </span>
                  </span>
                  <span v-else class="text-[11px] text-[#5A6E66]">Menyusul</span>
                </div>
              </div>
            </div>

            <!-- Card Footer -->
            <div class="pt-3 mt-auto border-t border-[#EBF2EE] flex items-center justify-between gap-2">
              <div v-if="(l.count ?? 0) > 0" class="peserta-chip">
                <i class="fas fa-users text-[11px]" aria-hidden="true" />
                <span class="tabular-nums">{{ l.count }} peserta</span>
              </div>
              <div v-else class="inline-flex items-center gap-1.5 text-xs text-[#5A6E66]">
                <i class="fas fa-user-plus text-[11px]" aria-hidden="true" />
                <span>Jadilah pendaftar pertama</span>
              </div>
              <span class="inline-flex items-center gap-1 text-xs font-semibold text-[#C8321A] group-hover:translate-x-0.5 transition-transform">
                <span>{{ l.status === 'selesai' ? 'Lihat Podium' : 'Detail' }}</span>
                <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
              </span>
            </div>
          </NuxtLink>
        </div>
      </section>
    </main>

    <!-- Zamrud Footer -->
    <footer class="bg-[#0B4F3A] text-white mt-auto">
      <div class="max-w-[1312px] mx-auto px-4 sm:px-7 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
        <div class="font-semibold">
          Panitia {{ cfg?.tahunAktif || "HUT RI ke-81" }} · {{ cfg?.kampungName || "Kampung Kadu Jaya" }}
        </div>
        <div class="text-[#D1FAE5]">
          Gratis tanpa login · Portal Resmi Perlombaan Warga
        </div>
      </div>
    </footer>
  </div>
</template>
