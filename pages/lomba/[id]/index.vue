<script setup lang="ts">
// Public lomba detail — sticky top bar, refined Merdeka hero, high-contrast PJ &
// Podium cards, responsive mobile Peserta list, and sticky mobile CTA bar.
import {
  getInitials,
  formatTanggalLomba,
  lombaTimeStatus,
  juaraLabel,
  displayKategoriName,
  toWaUrl,
} from "~/utils/format";
import { hexToRgba, hexLuminance, pickReadableText } from "~/utils/color";
import { useNotify } from "~/composables/useNotify";

const route = useRoute();
const notify = useNotify();
const id = computed(() => Number(route.params.id));

const { data, error } = await useFetch<{
  lomba: any;
  kategori: Array<{ id: string; nama: string; icon?: string; colorBg?: string; colorText?: string; colorBorder?: string }>;
  sections: Array<{
    key: string;
    title: string;
    rangeLabel: string;
    peserta: Array<{ nama: string; umur: number; jenisKelamin: "L" | "P"; kategoriId: string }>;
  }>;
  finalisByKategori: Record<string, any[]>;
  pjEntries: Array<{ katId: string; pj: { nama: string; kontak: string | null } }>;
  totalPeserta: number;
  totalJuara: number;
  totalFinalis: number;
  readinessAllReady: boolean;
}>(() => `/api/public/lomba/${id.value}`, { credentials: "include" });

if (error.value) {
  const statusCode = error.value.statusCode || 500;
  throw createError({
    statusCode,
    statusMessage: statusCode === 404 ? "Lomba tidak ditemukan" : "Gagal memuat detail lomba. Silakan coba lagi.",
  });
}

useHead(() => ({
  title: data.value?.lomba?.nama ? `${data.value.lomba.nama} — Lomba Kampung` : "Lomba Kampung",
}));

const l = computed(() => data.value?.lomba);
const kats = computed(() => data.value?.kategori ?? []);
const sections = computed(() => data.value?.sections ?? []);
const finalisByKategori = computed(() => data.value?.finalisByKategori ?? {});
const pjEntries = computed(() => data.value?.pjEntries ?? []);
const katMap = computed(() => new Map(kats.value.map((k: any) => [k.id, k])));

const eligibleKategori = computed(() =>
  Array.isArray(l.value?.kategoriEligible) ? l.value.kategoriEligible : []
);
const heroKategoriNames = computed(() =>
  Array.from(
    new Set(
      eligibleKategori.value
        .map((k: string) => displayKategoriName(k, katMap.value.get(k) as any))
        .filter(Boolean)
    )
  ).join(" · ")
);

// Strip leading bullet characters (•, -, *) stored in DB so ✓ doesn't double up
const cleanedSyarat = computed<string[]>(() =>
  (Array.isArray(l.value?.syarat) ? l.value.syarat : [])
    .map((s: string) => String(s || "").replace(/^[\s•·\-*–—]+/, "").trim())
    .filter(Boolean)
);

const kualMap = computed(() => l.value?.kategoriTutupAt?.kual || {});
const allKategoriTutup = computed(
  () => eligibleKategori.value.length > 0 && eligibleKategori.value.every((kid: string) => !!kualMap.value[kid])
);
const anyKategoriTutup = computed(() =>
  eligibleKategori.value.some((kid: string) => !!kualMap.value[kid])
);
const showJuaraTerpilih = computed(
  () => data.value?.readinessAllReady && (data.value?.totalJuara ?? 0) > 0
);
const timeStatus = computed(() =>
  l.value?.status === "aktif"
    ? lombaTimeStatus(l.value.jadwalByKategori, eligibleKategori.value)
    : "belum-dijadwalkan"
);
const publicStatus = computed(() => {
  if (l.value?.status === "selesai") return "selesai";
  if (showJuaraTerpilih.value) return "juara-terpilih";
  if (timeStatus.value === "akan-datang") return "akan-datang";
  if (timeStatus.value === "sedang-berlangsung") return "berlangsung";
  if (timeStatus.value === "lewat-jadwal") return "lewat-jadwal";
  if (allKategoriTutup.value || anyKategoriTutup.value) return "final";
  if (sections.value.length > 0 && eligibleKategori.value.length > 0) return "kualifikasi";
  return "belum-mulai";
});

const canRegister = computed(
  () => l.value?.status === "aktif" && l.value?.pendaftaranDibuka !== false
);

const showFinalis = computed(
  () => anyKategoriTutup.value && (data.value?.totalFinalis ?? 0) > 0
);

// Distinguish Anak (Laki-laki) vs Anak (Perempuan) in Podium headings
function podiumKatTitle(katId: string): string {
  const kat = katMap.value.get(katId);
  if (katId === "k_anak_l") return "Anak (Laki-laki)";
  if (katId === "k_anak_p") return "Anak (Perempuan)";
  return kat?.nama || displayKategoriName(katId, kat);
}

const STATUS_BADGES: Record<string, { label: string; bg: string; text: string; icon: string }> = {
  "coming-soon":    { label: "Coming Soon", bg: "#E5E7EB", text: "#374151", icon: "fa-clock" },
  "berlangsung":    { label: "Sedang Berlangsung", bg: "#FEF3C7", text: "#92400E", icon: "fa-bolt" },
  "kualifikasi":    { label: "Tahap Kualifikasi", bg: "#FEF3C7", text: "#92400E", icon: "fa-hourglass-half" },
  "final":          { label: "Tahap Final", bg: "#DBEAFE", text: "#1E40AF", icon: "fa-trophy" },
  "juara-terpilih": { label: "Juara Terpilih", bg: "#DCFCE7", text: "#15803D", icon: "fa-crown" },
  "selesai":        { label: "Lomba Selesai", bg: "#1F2937", text: "#FFFFFF", icon: "fa-flag-checkered" },
  "akan-datang":    { label: "Akan Datang", bg: "#EDE9FE", text: "#5B21B6", icon: "fa-calendar" },
  "lewat-jadwal":   { label: "Lewat Jadwal", bg: "#F3F4F6", text: "#374151", icon: "fa-calendar-xmark" },
  "belum-mulai":    { label: "Belum Mulai", bg: "#F3F4F6", text: "#374151", icon: "fa-circle-pause" },
};

// Group jadwal by public name
type JadwalGroup = { publicName: string; sampleKat?: any; jadwals: Array<{ tanggal: number; jam: string | null }> };
const jadwalGroups = computed<JadwalGroup[]>(() => {
  const seen = new Map<string, JadwalGroup>();
  const ordered: JadwalGroup[] = [];
  for (const kid of eligibleKategori.value) {
    const sampleKat = (katMap.value as any).get(kid);
    const publicName = displayKategoriName(kid, sampleKat);
    let g = seen.get(publicName);
    if (!g) {
      g = { publicName, sampleKat, jadwals: [] };
      seen.set(publicName, g);
      ordered.push(g);
    }
    const j = l.value?.jadwalByKategori?.[kid];
    if (j && j.tanggal != null) g.jadwals.push({ tanggal: j.tanggal, jam: j.jam });
  }
  return ordered;
});
const withJadwal = computed(() => jadwalGroups.value.filter((g) => g.jadwals.length > 0));

type EnrichedPeserta = {
  nama: string;
  umur: number;
  jenisKelamin: "L" | "P";
  kategoriId: string;
  kategoriLabel: string;
  jadwalTanggal: number | null;
  jadwalJam: string | null;
};
type EnrichedSection = {
  key: string;
  title: string;
  rangeLabel: string;
  icon: string;
  tintBg: string;
  accentText: string;
  borderColor: string;
  totalCount: number;
  earliestJadwal: { tanggal: number; jam: string | null; publicName: string } | null;
  peserta: EnrichedPeserta[];
};
const sectionsEnriched = computed<EnrichedSection[]>(() => {
  const out: EnrichedSection[] = [];
  const now = Date.now();
  for (const sec of sections.value) {
    const enrichedPeserta: EnrichedPeserta[] = [];
    for (const p of sec.peserta) {
      const kat = (katMap.value as any).get(p.kategoriId);
      const j = l.value?.jadwalByKategori?.[p.kategoriId];
      enrichedPeserta.push({
        nama: p.nama,
        umur: p.umur,
        jenisKelamin: p.jenisKelamin,
        kategoriId: p.kategoriId,
        kategoriLabel: displayKategoriName(p.kategoriId, kat),
        jadwalTanggal: j?.tanggal ?? null,
        jadwalJam: j?.jam ?? null,
      });
    }
    const withJadwalArr = enrichedPeserta
      .filter((p) => p.jadwalTanggal != null)
      .sort((a, b) => a.jadwalTanggal! - b.jadwalTanggal!);
    let earliest: EnrichedSection["earliestJadwal"] = null;
    for (const p of withJadwalArr) {
      const ts = p.jadwalTanggal! * 1000;
      if (ts >= now - 86_400_000) {
        const kat = (katMap.value as any).get(p.kategoriId);
        earliest = {
          tanggal: p.jadwalTanggal!,
          jam: p.jadwalJam ?? null,
          publicName: displayKategoriName(p.kategoriId, kat),
        };
        break;
      }
    }
    if (!earliest && withJadwalArr.length > 0) {
      const p = withJadwalArr[withJadwalArr.length - 1];
      const kat = (katMap.value as any).get(p.kategoriId);
      earliest = {
        tanggal: p.jadwalTanggal!,
        jam: p.jadwalJam ?? null,
        publicName: displayKategoriName(p.kategoriId, kat),
      };
    }
    const sampleKat = sec.peserta.length > 0 ? (katMap.value as any).get(sec.peserta[0].kategoriId) : null;
    const rawBg = sampleKat?.colorBg || "#FEF3C7";
    const accentText =
      sampleKat?.colorText && hexLuminance(sampleKat.colorText) < 0.45 ? sampleKat.colorText : "#9D1010";
    // Ensure pale/white colorBg still renders a clean subtle card tint
    const tintBg = hexLuminance(rawBg) > 0.92 ? "#F9FAFB" : hexToRgba(rawBg, 0.14);
    const rawIcon = sampleKat?.icon || "fa-users";
    const icon = rawIcon.startsWith("fa-") ? `fas ${rawIcon}` : rawIcon;
    out.push({
      key: sec.key,
      title: sec.title,
      rangeLabel: sec.rangeLabel,
      icon,
      tintBg,
      accentText,
      borderColor: hexToRgba(accentText, 0.22),
      totalCount: sec.peserta.length,
      earliestJadwal: earliest,
      peserta: enrichedPeserta,
    });
  }
  return out;
});

// Expandable section toggle so long lists (30-60 peserta) stay scannable on mobile
const INITIAL_VISIBLE = 12;
const expandedSections = ref<Record<string, boolean>>({});
function toggleSection(key: string) {
  expandedSections.value = {
    ...expandedSections.value,
    [key]: !expandedSections.value[key],
  };
}
function visiblePeserta(sec: EnrichedSection) {
  if (expandedSections.value[sec.key] || sec.peserta.length <= INITIAL_VISIBLE) {
    return sec.peserta;
  }
  return sec.peserta.slice(0, INITIAL_VISIBLE);
}

// Group PJ by public name
type PjGroup = { publicName: string; sampleKat?: any; pjs: Array<{ nama: string; kontak: string | null }> };
const pjGroups = computed<PjGroup[]>(() => {
  const seen = new Map<string, PjGroup>();
  const ordered: PjGroup[] = [];
  for (const kid of eligibleKategori.value) {
    const kat = (katMap.value as any).get(kid);
    if (!kat) continue;
    const pjs = pjEntries.value.filter((e) => e.katId === kid).map((e) => e.pj);
    if (pjs.length === 0) continue;
    const publicName = displayKategoriName(kid, kat);
    let group = seen.get(publicName);
    if (!group) {
      group = { publicName, sampleKat: kat, pjs: [] };
      seen.set(publicName, group);
      ordered.push(group);
    }
    for (const pj of pjs) {
      if (!group.pjs.some((p) => p.nama === pj.nama)) group.pjs.push(pj);
    }
  }
  return ordered;
});

function pjHeaderStyle(kat?: any) {
  const bg = kat?.colorBg || "#F3F4F6";
  const color = pickReadableText(bg, kat?.colorText);
  return {
    background: bg,
    color,
    borderBottom: `1px solid ${kat?.colorBorder || "#E5E7EB"}`,
  };
}

async function shareLomba() {
  if (!l.value) return;
  const url = typeof window !== "undefined" ? window.location.href : "";
  const title = `${l.value.nama} — Lomba 17 Agustus`;
  const text = `Yuk cek info & daftar lomba ${l.value.nama} (${heroKategoriNames.value})!`;
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ title, text, url });
    } catch {
      // User dismissed share sheet
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    notify.success("Link lomba disalin ke clipboard");
  } catch {
    notify.error("Gagal menyalin link lomba");
  }
}
</script>

<template>
  <div v-if="l" class="mobile-page">
    <!-- Sticky Merah Putih Topbar -->
    <header class="app-header">
      <div class="header-content header-content-wide">
        <NuxtLink
          to="/"
          class="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center flex-shrink-0 transition-colors"
          aria-label="Kembali ke daftar lomba"
        >
          <i class="fas fa-arrow-left" aria-hidden="true" />
        </NuxtLink>
        <div class="min-w-0 flex-1">
          <div class="text-[11px] text-white/80 font-semibold leading-none mb-0.5 truncate">Detail Lomba</div>
          <div class="text-sm sm:text-base font-extrabold text-white leading-tight truncate">{{ l.nama }}</div>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-colors flex-shrink-0 cursor-pointer"
          aria-label="Bagikan link lomba"
          @click="shareLomba"
        >
          <i class="fas fa-share-nodes" aria-hidden="true" />
          <span class="hidden sm:inline">Bagikan</span>
        </button>
      </div>
    </header>

    <!-- Refined Merdeka Detail Hero -->
    <section class="detail-hero">
      <div class="detail-hero-content max-w-[760px] mx-auto">
        <div
          class="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white/15 backdrop-blur-md border border-white/30 shadow-lg flex items-center justify-center text-5xl sm:text-6xl mx-auto mb-3.5"
          aria-hidden="true"
        >
          {{ l.emoji }}
        </div>
        <h1 class="text-2xl sm:text-3xl font-extrabold mb-3 leading-tight tracking-tight drop-shadow-sm">
          {{ l.nama }}
        </h1>
        <div class="flex items-center justify-center gap-2 flex-wrap">
          <span v-if="heroKategoriNames" class="hero-pill">
            <i class="fas fa-tag text-[11px]" aria-hidden="true" />
            <span>{{ heroKategoriNames }}</span>
          </span>
          <span
            v-if="STATUS_BADGES[publicStatus]"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-sm"
            :style="{ background: STATUS_BADGES[publicStatus].bg, color: STATUS_BADGES[publicStatus].text }"
          >
            <i :class="['fas', STATUS_BADGES[publicStatus].icon, 'text-[11px]']" aria-hidden="true" />
            <span>{{ STATUS_BADGES[publicStatus].label }}</span>
          </span>
          <span class="hero-pill">
            <i :class="['fas', l.faseEnabled ? 'fa-sitemap' : 'fa-stream', 'text-[11px]']" aria-hidden="true" />
            <span>{{ l.faseEnabled ? "3 Fase (Kualifikasi · Semi · Final)" : "2 Fase (Kualifikasi · Final)" }}</span>
          </span>
        </div>
      </div>
    </section>

    <main class="app-content max-w-[1100px] mx-auto w-full" :class="canRegister ? 'pb-28 md:pb-10' : ''">
      <!-- Deskripsi -->
      <section
        v-if="l.deskripsi"
        class="relative mb-5 p-4 sm:p-5 rounded-2xl border border-[#F2DADA] bg-gradient-to-br from-[#FFF5F5] via-white to-white shadow-sm overflow-hidden"
      >
        <i class="fas fa-quote-right absolute top-3 right-4 text-2xl text-primary opacity-15" aria-hidden="true" />
        <h2 class="text-[11px] font-extrabold text-[#9D1010] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
          <i class="fas fa-book-open text-[10px]" aria-hidden="true" /> Tentang Lomba
        </h2>
        <p class="text-sm text-[#1F2937] leading-relaxed break-words relative z-[1]">{{ l.deskripsi }}</p>
      </section>

      <!-- Finalis & Juara Podium (elevated above full participant roster!) -->
      <section v-if="showFinalis" class="info-section mb-5 border-[#FDE68A] bg-gradient-to-b from-[#FFFDF5] to-white">
        <div class="flex items-center justify-between gap-2 mb-4">
          <h2 class="text-sm font-extrabold text-[#111827] flex items-center gap-2">
            <span class="w-7 h-7 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center text-xs" aria-hidden="true">
              <i class="fas fa-trophy" />
            </span>
            <span>Finalis &amp; Juara</span>
          </h2>
          <span v-if="(data?.totalJuara ?? 0) > 0" class="status-badge status-approved">
            <i class="fas fa-crown" aria-hidden="true" /> {{ data?.totalJuara }} Juara
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <template v-for="katId in eligibleKategori" :key="katId">
            <div
              v-if="finalisByKategori[katId] && finalisByKategori[katId].length > 0"
              class="bg-white border border-[#E6E9EF] rounded-xl p-3.5 shadow-sm"
            >
              <h3 class="text-xs font-extrabold text-[#374151] uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
                <i class="fas fa-medal text-primary text-[11px]" aria-hidden="true" />
                <span>{{ podiumKatTitle(katId) }}</span>
              </h3>
              <div class="space-y-2">
                <div
                  v-for="f in finalisByKategori[katId]"
                  :key="f.pendaftarId"
                  class="flex items-center gap-2.5 p-2.5 rounded-xl border"
                  :class="
                    f.juaraRank === 1
                      ? 'bg-[#FFFBEB] border-[#FCD34D]'
                      : f.juaraRank === 2
                        ? 'bg-[#F8FAFC] border-[#CBD5E1]'
                        : f.juaraRank === 3
                          ? 'bg-[#FFF7ED] border-[#FDBA74]'
                          : 'bg-white border-[#EEF0F4]'
                  "
                >
                  <span
                    v-if="f.juaraRank"
                    :class="[
                      'text-sm font-extrabold w-9 h-9 flex items-center justify-center rounded-full flex-shrink-0 shadow-sm',
                      f.juaraRank === 1
                        ? 'bg-gradient-to-br from-[#FDE047] to-[#F59E0B] text-[#78350F]'
                        : f.juaraRank === 2
                          ? 'bg-gradient-to-br from-[#E5E7EB] to-[#CBD5E1] text-[#1F2937]'
                          : 'bg-gradient-to-br from-[#D97706] to-[#9A3412] text-white',
                    ]"
                  >
                    {{ f.juaraRank }}
                  </span>
                  <span
                    v-else
                    class="text-[11px] font-extrabold text-[#4B5563] bg-[#F3F4F6] w-9 h-9 flex items-center justify-center rounded-full flex-shrink-0"
                  >
                    F
                  </span>
                  <div class="flex-1 min-w-0">
                    <div class="text-sm font-bold text-[#111827] truncate">{{ f.nama }}</div>
                    <div class="text-xs text-[#4B5563]">
                      {{ f.umur }} th · {{ f.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
                    </div>
                  </div>
                  <span
                    v-if="f.juaraRank"
                    class="text-xs font-extrabold px-2.5 py-0.5 rounded-full flex-shrink-0"
                    :class="
                      f.juaraRank === 1
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : f.juaraRank === 2
                          ? 'bg-[#E2E8F0] text-[#1E293B]'
                          : 'bg-[#FFEDD5] text-[#9A3412]'
                    "
                  >
                    {{ juaraLabel(katId, f.juaraRank, true) }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </div>
      </section>

      <!-- Info Grid: Syarat & Jadwal (left) + PJ (right) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 lg:items-start gap-4">
        <div class="space-y-4">
          <!-- Syarat & Ketentuan (hidden cleanly when empty) -->
          <section v-if="cleanedSyarat.length > 0" class="info-section">
            <h2 class="text-sm font-extrabold mb-3 text-[#111827] flex items-center gap-2">
              <i class="fas fa-clipboard-list text-primary" aria-hidden="true" />
              <span>Syarat &amp; Ketentuan</span>
            </h2>
            <ul class="space-y-2.5 text-sm text-[#374151] list-none p-0 m-0 leading-relaxed">
              <li v-for="(s, i) in cleanedSyarat" :key="i" class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center text-[10px] mt-0.5 flex-shrink-0" aria-hidden="true">
                  <i class="fas fa-check" />
                </span>
                <span>{{ s }}</span>
              </li>
            </ul>
          </section>

          <!-- Jadwal Pelaksanaan -->
          <section class="info-section">
            <h2 class="text-sm font-extrabold mb-3 text-[#111827] flex items-center gap-2">
              <i class="far fa-calendar text-primary" aria-hidden="true" />
              <span>Jadwal Pelaksanaan</span>
            </h2>
            <div v-if="withJadwal.length === 0" class="text-center py-4 text-[#4B5563] text-sm bg-[#F9FAFB] rounded-xl">
              Jadwal pelaksanaan belum diumumkan panitia.
            </div>
            <div v-else class="space-y-2.5">
              <div
                v-for="g in withJadwal"
                :key="g.publicName"
                class="flex items-center gap-3 p-3 bg-[#F9FAFB] border border-[#EEF0F4] rounded-xl"
              >
                <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center flex-shrink-0 shadow-sm" aria-hidden="true">
                  <i class="far fa-calendar text-sm" />
                </div>
                <div class="flex-1 min-w-0 flex flex-col gap-0.5 leading-snug">
                  <div class="text-[11px] font-extrabold text-[#9D1010] uppercase tracking-wide">{{ g.publicName }}</div>
                  <template v-if="g.jadwals.every((j) => j.tanggal === g.jadwals[0].tanggal)">
                    <div class="font-bold text-sm text-[#111827]">
                      {{ formatTanggalLomba(g.jadwals[0].tanggal, "weekday-long") }}
                    </div>
                  </template>
                  <template v-else>
                    <div class="font-bold text-sm text-[#111827] flex flex-col gap-0.5">
                      <span v-for="t in Array.from(new Set(g.jadwals.map((j) => j.tanggal)))" :key="t">
                        {{ formatTanggalLomba(t, "weekday-long") }}
                      </span>
                    </div>
                  </template>
                  <div
                    v-if="Array.from(new Set(g.jadwals.map((j) => j.jam).filter((j): j is string => !!j))).length > 0"
                    class="text-xs text-[#4B5563] font-medium"
                  >
                    Pukul {{ Array.from(new Set(g.jadwals.map((j) => j.jam).filter((j): j is string => !!j))).join(", ") }} WIB
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- Penanggung Jawab -->
        <section class="info-section">
          <h2 class="text-sm font-extrabold mb-3 text-[#111827] flex items-center gap-2">
            <i class="fas fa-user-tie text-primary" aria-hidden="true" />
            <span>Penanggung Jawab</span>
            <span v-if="new Set(pjEntries.map((e) => e.katId)).size > 1" class="text-xs font-medium text-[#6B7280]">
              (per kategori)
            </span>
          </h2>
          <div v-if="pjGroups.length === 0" class="text-center py-4 text-[#4B5563] text-sm bg-[#F9FAFB] rounded-xl">
            Belum ada PJ yang ditugaskan.
          </div>
          <div v-else class="space-y-3">
            <div v-for="g in pjGroups" :key="g.publicName" class="border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div
                class="px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide flex items-center justify-between"
                :style="pjHeaderStyle(g.sampleKat)"
              >
                <span class="flex items-center gap-1.5">
                  <i class="fas fa-tag text-[10px]" aria-hidden="true" />
                  <span>{{ g.publicName }}</span>
                </span>
                <span class="text-[11px] font-bold opacity-85 normal-case">{{ g.pjs.length }} PJ</span>
              </div>
              <div class="divide-y divide-[#F3F4F6]">
                <div v-for="(pj, pjIdx) in g.pjs" :key="pjIdx" class="flex items-center gap-3 p-3 bg-white">
                  <div class="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center font-extrabold text-xs flex-shrink-0 shadow-sm" aria-hidden="true">
                    {{ getInitials(pj.nama) }}
                  </div>
                  <div class="flex-1 min-w-0 leading-snug">
                    <div class="font-bold text-sm text-[#111827] truncate">{{ pj.nama }}</div>
                    <div v-if="pj.kontak" class="text-xs text-[#4B5563]">{{ pj.kontak }}</div>
                  </div>
                  <a
                    v-if="toWaUrl(pj.kontak)"
                    :href="toWaUrl(pj.kontak)!"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 min-h-[38px] bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-bold transition-colors no-underline shadow-sm"
                    :aria-label="`Chat WhatsApp ${pj.nama}`"
                    :title="`Chat WhatsApp ${pj.nama}`"
                  >
                    <i class="fab fa-whatsapp text-sm" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Peserta Terdaftar -->
      <section class="info-section mt-5">
        <div class="flex items-center justify-between gap-2 mb-3.5">
          <h2 class="text-sm font-extrabold text-[#111827] flex items-center gap-2">
            <i class="fas fa-users text-primary" aria-hidden="true" />
            <span>Peserta Terdaftar</span>
          </h2>
          <span class="text-xs font-bold bg-[#FCE0E0] text-[#9D1010] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 tabular-nums">
            <i class="fas fa-check-circle text-[10px]" aria-hidden="true" />
            <span>{{ data?.totalPeserta ?? 0 }} disetujui</span>
          </span>
        </div>

        <div v-if="sectionsEnriched.length === 0" class="text-center py-6 bg-[#F9FAFB] rounded-xl border border-dashed border-[#D8DDE6]">
          <p class="text-sm font-bold text-[#374151] mb-1">Belum ada peserta terdaftar</p>
          <p class="text-xs text-[#6B7280]">
            {{ canRegister ? "Jadilah warga pertama yang mendaftar lomba ini!" : "Daftar peserta akan muncul setelah diverifikasi panitia." }}
          </p>
        </div>

        <div v-else class="space-y-3.5">
          <div
            v-for="sec in sectionsEnriched"
            :key="sec.key"
            class="rounded-2xl border overflow-hidden"
            :style="{ background: sec.tintBg, borderColor: sec.borderColor }"
          >
            <div class="px-3.5 py-3 flex items-start gap-3">
              <div
                class="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-white shadow-sm"
                :style="{ color: sec.accentText }"
                aria-hidden="true"
              >
                <i class="text-sm" :class="sec.icon" />
              </div>
              <div class="flex-1 min-w-0 leading-snug">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h3 class="text-sm font-extrabold text-[#111827]">{{ sec.title }}</h3>
                  <span class="text-xs font-semibold text-[#4B5563]">· {{ sec.rangeLabel }}</span>
                </div>
                <div v-if="sec.earliestJadwal" class="mt-1.5">
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white text-xs font-bold text-[#374151] shadow-sm border border-[#E6E9EF]">
                    <i class="far fa-calendar text-[11px] text-primary" aria-hidden="true" />
                    <span>{{ formatTanggalLomba(sec.earliestJadwal.tanggal, "weekday-long") }}</span>
                    <template v-if="sec.earliestJadwal.jam">
                      <span class="text-[#9CA3AF]">·</span>
                      <span>{{ sec.earliestJadwal.jam }} WIB</span>
                    </template>
                  </span>
                </div>
                <div v-else class="mt-1 text-xs text-[#4B5563]">Jadwal menyusul</div>
              </div>
              <span
                class="text-xs font-extrabold bg-white px-2.5 py-1 rounded-full flex-shrink-0 shadow-sm inline-flex items-center gap-1 border border-[#E6E9EF] tabular-nums"
                :style="{ color: sec.accentText }"
              >
                <i class="fas fa-user-group text-[10px]" aria-hidden="true" />
                <span>{{ sec.totalCount }}</span>
              </span>
            </div>

            <div class="p-3 pt-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              <div
                v-for="(p, i) in visiblePeserta(sec)"
                :key="`${sec.key}-${i}`"
                class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white border border-[#E6E9EF] shadow-sm"
              >
                <div
                  class="w-9 h-9 rounded-full flex items-center justify-center font-extrabold text-xs flex-shrink-0 text-white"
                  :style="{ background: sec.accentText }"
                  aria-hidden="true"
                >
                  {{ getInitials(p.nama) }}
                </div>
                <div class="flex-1 min-w-0 leading-tight">
                  <div class="text-sm font-bold text-[#111827] truncate">{{ p.nama }}</div>
                  <div class="text-xs text-[#4B5563] flex items-center gap-1.5 mt-0.5">
                    <i :class="['fas', p.jenisKelamin === 'L' ? 'fa-mars text-[#1D4ED8]' : 'fa-venus text-[#BE185D]']" class="text-[10px]" aria-hidden="true" />
                    <span>{{ p.umur }} th</span>
                    <template v-if="p.jadwalJam">
                      <span class="text-[#9CA3AF]">·</span>
                      <span>{{ p.jadwalJam }} WIB</span>
                    </template>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="sec.peserta.length > INITIAL_VISIBLE" class="px-3 pb-3 text-center">
              <button
                type="button"
                class="btn btn-secondary btn-sm bg-white"
                @click="toggleSection(sec.key)"
              >
                <i class="fas" :class="expandedSections[sec.key] ? 'fa-chevron-up' : 'fa-chevron-down'" aria-hidden="true" />
                <span>
                  {{
                    expandedSections[sec.key]
                      ? "Tampilkan lebih sedikit"
                      : `Lihat semua (${sec.peserta.length} peserta)`
                  }}
                </span>
              </button>
            </div>
          </div>
        </div>

        <p v-if="sectionsEnriched.length > 0" class="text-xs text-[#6B7280] text-center mt-3.5">
          Peserta tampil di daftar ini setelah pendaftaran diverifikasi panitia.
        </p>
      </section>

      <!-- Desktop CTA / Closed / Finished State -->
      <div v-if="canRegister" id="cta-daftar" class="mt-6">
        <div class="bg-gradient-to-br from-[#FFF5F5] to-white border-2 border-primary/40 rounded-2xl p-5 sm:p-6 text-center shadow-sm">
          <h2 class="text-base sm:text-lg font-extrabold text-[#9D1010] mb-1">Siap ikut {{ l.nama }}?</h2>
          <p class="text-xs sm:text-sm text-[#4B5563] mb-4">Gratis, tanpa perlu login, daftar kurang dari 1 menit.</p>
          <NuxtLink :to="`/lomba/daftar/${l.id}`" class="btn btn-primary w-full sm:w-auto sm:px-8 no-underline">
            <i class="fas fa-pen-to-square" aria-hidden="true" />
            <span>Daftar Sekarang</span>
          </NuxtLink>
        </div>
      </div>

      <div v-else-if="l.status === 'selesai'" class="notice notice-info mt-6">
        <i class="fas fa-flag-checkered" aria-hidden="true" />
        <div>
          <strong>Perlombaan ini telah selesai.</strong>
          <p class="m-0 text-xs mt-0.5">Terima kasih kepada seluruh peserta dan warga yang telah berpartisipasi!</p>
        </div>
      </div>

      <div v-else-if="l.pendaftaranDibuka === false" class="notice notice-warn mt-6">
        <i class="fas fa-lock" aria-hidden="true" />
        <div>
          <strong>Pendaftaran untuk lomba ini sedang ditutup.</strong>
          <p class="m-0 text-xs mt-0.5">Hubungi PJ lomba atau cek perlombaan lain yang masih dibuka.</p>
        </div>
      </div>
    </main>

    <!-- Sticky Mobile Bottom Registration Bar -->
    <Teleport to="body">
      <div v-if="canRegister" class="form-progress md:hidden">
        <div class="flex items-center gap-3 max-w-[600px] mx-auto">
          <div class="flex-1 min-w-0">
            <div class="text-[11px] font-bold text-[#15803D] flex items-center gap-1">
              <i class="fas fa-circle-check text-[10px]" aria-hidden="true" /> Pendaftaran dibuka
            </div>
            <div class="text-sm font-extrabold text-[#111827] truncate">{{ l.nama }}</div>
          </div>
          <NuxtLink
            :to="`/lomba/daftar/${l.id}`"
            class="btn btn-primary !py-2.5 !px-4 !text-xs flex-shrink-0 no-underline"
          >
            <i class="fas fa-pen-to-square" aria-hidden="true" />
            <span>Daftar</span>
          </NuxtLink>
        </div>
      </div>
    </Teleport>
  </div>
</template>
