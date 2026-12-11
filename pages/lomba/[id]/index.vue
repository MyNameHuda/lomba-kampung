<script setup lang="ts">
// Public lomba detail — Concept B Zamrud Nusantara Edition.
// Sticky capsule topbar, Two-Tone Bento Stage, Deep Emerald Stepped Podium Showcase,
// 3-column Bento Info Deck (Syarat / Jadwal / PJ WhatsApp), Peserta roster, & sticky mobile dock.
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

const eligibleKategori = computed<string[]>(() =>
  Array.isArray(l.value?.kategoriEligible) ? l.value.kategoriEligible : []
);
const eligibleKategoriTags = computed(() => {
  const seen = new Set<string>();
  const tags: Array<{ nama: string; colorBg?: string; colorText?: string; colorBorder?: string }> = [];
  for (const kid of eligibleKategori.value) {
    const kObj = katMap.value.get(kid) as any;
    const nama = displayKategoriName(kid, kObj);
    if (!nama || seen.has(nama)) continue;
    seen.add(nama);
    tags.push({
      nama,
      colorBg: kObj?.colorBg,
      colorText: kObj?.colorText,
      colorBorder: kObj?.colorBorder,
    });
  }
  return tags;
});
const heroKategoriNames = computed(() =>
  Array.from(
    new Set(
      eligibleKategori.value
        .map((k: string) => displayKategoriName(k, katMap.value.get(k) as any))
        .filter(Boolean)
    )
  ).join(" · ")
);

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

function podiumKatTitle(katId: string): string {
  const kat = katMap.value.get(katId);
  if (katId === "k_anak_l") return "Anak (Laki-laki)";
  if (katId === "k_anak_p") return "Anak (Perempuan)";
  return kat?.nama || displayKategoriName(katId, kat);
}

const STATUS_BADGES: Record<string, { label: string; bg: string; text: string; icon: string }> = {
  "coming-soon":    { label: "Coming Soon", bg: "#EBF2EE", text: "#475B53", icon: "fa-clock" },
  "berlangsung":    { label: "Sedang Berlangsung", bg: "#FEF6E4", text: "#9A5804", icon: "fa-bolt" },
  "kualifikasi":    { label: "Tahap Kualifikasi", bg: "#FEF6E4", text: "#9A5804", icon: "fa-hourglass-half" },
  "final":          { label: "Tahap Final", bg: "#E7F6F8", text: "#0E6B74", icon: "fa-trophy" },
  "juara-terpilih": { label: "Juara Terpilih", bg: "#E3F2EC", text: "#0B4F3A", icon: "fa-crown" },
  "selesai":        { label: "Lomba Selesai", bg: "#063325", text: "#FFFFFF", icon: "fa-flag-checkered" },
  "akan-datang":    { label: "Akan Datang", bg: "#E7F6F8", text: "#0E6B74", icon: "fa-calendar" },
  "lewat-jadwal":   { label: "Lewat Jadwal", bg: "#EBF2EE", text: "#475B53", icon: "fa-calendar-xmark" },
  "belum-mulai":    { label: "Belum Mulai", bg: "#EBF2EE", text: "#5A6E66", icon: "fa-circle-pause" },
};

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

const primaryJadwal = computed(() => {
  const all = withJadwal.value.flatMap((g) => g.jadwals);
  if (all.length === 0) return null;
  return all.sort((a, b) => a.tanggal - b.tanggal)[0];
});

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
    const rawBg = sampleKat?.colorBg || "#E3F2EC";
    const accentText =
      sampleKat?.colorText && hexLuminance(sampleKat.colorText) < 0.45 ? sampleKat.colorText : "#0B4F3A";
    const tintBg = hexLuminance(rawBg) > 0.92 ? "#F5F8F6" : hexToRgba(rawBg, 0.16);
    const rawIcon = sampleKat?.icon || "fa-users";
    const icon = rawIcon.startsWith("fa-") ? `fas ${rawIcon}` : rawIcon;
    out.push({
      key: sec.key,
      title: sec.title,
      rangeLabel: sec.rangeLabel,
      icon,
      tintBg,
      accentText,
      borderColor: hexToRgba(accentText, 0.24),
      totalCount: sec.peserta.length,
      earliestJadwal: earliest,
      peserta: enrichedPeserta,
    });
  }
  return out;
});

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
  const bg = kat?.colorBg || "#EBF2EE";
  const color = pickReadableText(bg, kat?.colorText);
  return {
    background: bg,
    color,
    borderBottom: `1px solid ${kat?.colorBorder || "#D6E2DC"}`,
  };
}

// Active podium category tab when multiple categories have finalists
const podiumKatIds = computed(() =>
  eligibleKategori.value.filter((kid: string) => (finalisByKategori.value[kid]?.length ?? 0) > 0)
);
const activePodiumKat = ref<string | null>(null);
watch(
  podiumKatIds,
  (ids) => {
    if (ids.length > 0 && (!activePodiumKat.value || !ids.includes(activePodiumKat.value))) {
      activePodiumKat.value = ids[0];
    }
  },
  { immediate: true }
);
const activePodiumList = computed(() =>
  activePodiumKat.value ? finalisByKategori.value[activePodiumKat.value] || [] : []
);
const activePodiumTop3 = computed(() => ({
  1: activePodiumList.value.find((f: any) => f.juaraRank === 1) || null,
  2: activePodiumList.value.find((f: any) => f.juaraRank === 2) || null,
  3: activePodiumList.value.find((f: any) => f.juaraRank === 3) || null,
}));
const activePodiumOthers = computed(() =>
  activePodiumList.value.filter((f: any) => !f.juaraRank)
);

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
    <!-- Sticky Top Capsule Bar -->
    <header class="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D6E2DC]">
      <div class="max-w-[1312px] mx-auto px-4 sm:px-7 py-3 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <NuxtLink
            to="/"
            class="btn btn-secondary btn-sm no-underline flex-shrink-0"
            aria-label="Kembali ke daftar lomba"
          >
            <i class="fas fa-arrow-left text-[11px]" aria-hidden="true" />
            <span class="hidden sm:inline">Daftar Lomba</span>
            <span class="sm:hidden">Kembali</span>
          </NuxtLink>
          <div class="hidden sm:flex items-center gap-2 text-xs text-[#5A6E66] min-w-0">
            <span>Cabang Lomba</span>
            <span>/</span>
            <span class="font-semibold text-[#11221C] truncate">{{ l.nama }}</span>
          </div>
        </div>

        <div class="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            aria-label="Bagikan link lomba"
            @click="shareLomba"
          >
            <i class="fas fa-share-nodes text-[11px]" aria-hidden="true" />
            <span>Bagikan</span>
          </button>
          <NuxtLink
            v-if="canRegister"
            :to="`/lomba/daftar/${l.id}`"
            class="btn btn-primary btn-sm no-underline hidden sm:inline-flex"
          >
            <span>Daftar Sekarang</span>
            <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>
    </header>

    <main class="app-content w-full space-y-5" :class="canRegister ? 'pb-28 md:pb-12' : ''">
      <!-- Two-Tone Bento Stage (Concept B Signature) -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-5">
        <!-- Left White Identity Card -->
        <div class="lg:col-span-8 bg-white border border-[#D6E2DC] rounded-[24px] p-5 sm:p-7 flex flex-col justify-between gap-4 shadow-sm">
          <div class="space-y-4">
            <div class="flex items-center gap-2.5 flex-wrap">
              <div
                class="w-12 h-12 rounded-2xl bg-[#FDF0EC] border border-[#F2C4B8] flex items-center justify-center text-2xl flex-shrink-0"
                aria-hidden="true"
              >
                {{ l.emoji }}
              </div>
              <span
                v-if="STATUS_BADGES[publicStatus]"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold"
                :style="{ background: STATUS_BADGES[publicStatus].bg, color: STATUS_BADGES[publicStatus].text }"
              >
                <i :class="['fas', STATUS_BADGES[publicStatus].icon, 'text-[10px]']" aria-hidden="true" />
                <span>{{ STATUS_BADGES[publicStatus].label }}</span>
              </span>
              <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#EBF2EE] text-[#475B53]">
                <i :class="['fas', l.faseEnabled ? 'fa-sitemap' : 'fa-stream', 'text-[10px]']" aria-hidden="true" />
                <span>{{ l.faseEnabled ? "3 Fase (Kualifikasi · Semi · Final)" : "2 Fase (Kualifikasi · Final)" }}</span>
              </span>
            </div>

            <div>
              <h1 class="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#11221C] leading-tight">
                {{ l.nama }}
              </h1>
              <p v-if="l.deskripsi" class="text-sm text-[#475B53] mt-2 leading-relaxed max-w-[660px]">
                {{ l.deskripsi }}
              </p>
            </div>

            <!-- Eligible Category Chips -->
            <div v-if="eligibleKategoriTags.length > 0" class="flex flex-wrap gap-1.5">
              <KatTag
                v-for="tag in eligibleKategoriTags"
                :key="tag.nama"
                :nama="tag.nama"
                :color-bg="tag.colorBg"
                :color-text="tag.colorText"
                :color-border="tag.colorBorder"
              />
            </div>
          </div>
        </div>

        <!-- Right Zamrud Action Card -->
        <div class="lg:col-span-4 rounded-[24px] bg-[#0B4F3A] text-white p-5 sm:p-7 flex flex-col justify-between gap-5 shadow-sm">
          <div class="space-y-2">
            <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4B63D]">
              {{ canRegister ? `Pendaftaran Dibuka · ${data?.totalPeserta ?? 0} Disetujui` : l.status === 'selesai' ? 'Perlombaan Selesai' : 'Pendaftaran Ditutup' }}
            </div>
            <div class="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
              <template v-if="primaryJadwal">
                {{ formatTanggalLomba(primaryJadwal.tanggal, "short") }}
                <span v-if="primaryJadwal.jam"> · {{ primaryJadwal.jam }} WIB</span>
              </template>
              <template v-else>
                Jadwal Menyusul
              </template>
            </div>
            <p class="text-xs text-[#D1FAE5] leading-relaxed">
              {{
                canRegister
                  ? "Gratis tanpa akun · Pendaftaran kurang dari 1 menit langsung dapat kartu peserta PNG."
                  : l.status === "selesai"
                    ? "Terima kasih kepada seluruh peserta dan warga yang telah berpartisipasi."
                    : "Hubungi penanggung jawab lomba atau cek cabang lomba lain yang masih dibuka."
              }}
            </p>
          </div>

          <NuxtLink
            v-if="canRegister"
            :to="`/lomba/daftar/${l.id}`"
            class="btn btn-primary w-full no-underline justify-center"
          >
            <span>Daftar Lomba Ini Sekarang</span>
            <i class="fas fa-arrow-right text-xs" aria-hidden="true" />
          </NuxtLink>
          <NuxtLink
            v-else
            to="/"
            class="btn w-full no-underline justify-center bg-[#063325] text-white border border-white/20 hover:bg-[#04241a]"
          >
            <i class="fas fa-arrow-left text-xs" aria-hidden="true" />
            <span>Lihat Lomba Lainnya</span>
          </NuxtLink>
        </div>
      </section>

      <!-- Deep Emerald Stepped Podium Showcase (Concept B Signature) -->
      <section v-if="showFinalis" class="rounded-[24px] bg-[#063325] text-white p-5 sm:p-7 shadow-sm space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4B63D]">
              Podium Juara &amp; Finalis · {{ activePodiumKat ? podiumKatTitle(activePodiumKat) : "" }}
            </div>
            <h2 class="text-xl sm:text-2xl font-semibold tracking-tight text-white mt-0.5">
              Para Pemenang Babak Final
            </h2>
          </div>

          <div v-if="podiumKatIds.length > 1" class="flex items-center gap-1.5 flex-wrap">
            <button
              v-for="kid in podiumKatIds"
              :key="kid"
              type="button"
              class="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer"
              :class="
                activePodiumKat === kid
                  ? 'bg-[#F4B63D] text-[#11221C]'
                  : 'bg-[#0B4F3A] text-[#D1FAE5] hover:text-white'
              "
              @click="activePodiumKat = kid"
            >
              {{ podiumKatTitle(kid) }}
            </button>
          </div>
          <span
            v-else-if="(data?.totalJuara ?? 0) > 0"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4B63D] text-[#11221C] text-xs font-semibold self-start"
          >
            <i class="fas fa-crown text-[10px]" aria-hidden="true" />
            <span>{{ data?.totalJuara }} Juara Terpilih</span>
          </span>
        </div>

        <!-- Stepped 3-Column Podium when any top-3 winner exists -->
        <div
          v-if="activePodiumTop3[1] || activePodiumTop3[2] || activePodiumTop3[3]"
          class="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end"
        >
          <!-- Juara 2 (Left on Desktop, 2nd on Mobile) -->
          <div
            v-if="activePodiumTop3[2]"
            class="order-2 md:order-1 rounded-2xl bg-white text-[#11221C] p-5 text-center border border-[#D6E2DC]"
          >
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#0E6B74] mb-1">
              {{ juaraLabel(activePodiumKat || "", 2, true) }} · Perak
            </div>
            <div class="text-lg font-semibold text-[#11221C] truncate">{{ activePodiumTop3[2].nama }}</div>
            <div class="text-xs text-[#475B53] mt-1">
              {{ activePodiumTop3[2].umur }} th · {{ activePodiumTop3[2].jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
            </div>
          </div>

          <!-- Juara 1 (Center Elevated Gold on Desktop, 1st on Mobile) -->
          <div
            v-if="activePodiumTop3[1]"
            class="order-1 md:order-2 rounded-2xl bg-[#FEF6E4] text-[#11221C] p-6 text-center border-2 border-[#F4B63D] shadow-md"
          >
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#9A5804] mb-1">
              {{ juaraLabel(activePodiumKat || "", 1, true) }} · Emas Utama
            </div>
            <div class="text-xl font-semibold text-[#11221C] truncate">{{ activePodiumTop3[1].nama }}</div>
            <div class="text-xs text-[#9A5804] font-medium mt-1">
              {{ activePodiumTop3[1].umur }} th · {{ activePodiumTop3[1].jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
            </div>
          </div>

          <!-- Juara 3 (Right on Desktop, 3rd on Mobile) -->
          <div
            v-if="activePodiumTop3[3]"
            class="order-3 rounded-2xl bg-white text-[#11221C] p-5 text-center border border-[#D6E2DC]"
          >
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#C8321A] mb-1">
              {{ juaraLabel(activePodiumKat || "", 3, true) }} · Perunggu
            </div>
            <div class="text-lg font-semibold text-[#11221C] truncate">{{ activePodiumTop3[3].nama }}</div>
            <div class="text-xs text-[#475B53] mt-1">
              {{ activePodiumTop3[3].umur }} th · {{ activePodiumTop3[3].jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
            </div>
          </div>
        </div>

        <!-- Additional Finalists (without medal yet) -->
        <div v-if="activePodiumOthers.length > 0" class="pt-1">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[#D1FAE5] mb-2">
            Finalis Lolos Babak Final
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div
              v-for="f in activePodiumOthers"
              :key="f.pendaftarId"
              class="rounded-xl bg-[#0B4F3A] border border-white/15 px-3.5 py-2.5 flex items-center gap-2.5"
            >
              <span class="w-7 h-7 rounded-full bg-[#063325] text-[#F4B63D] text-xs font-semibold flex items-center justify-center flex-shrink-0">
                F
              </span>
              <div class="min-w-0">
                <div class="text-sm font-semibold text-white truncate">{{ f.nama }}</div>
                <div class="text-[11px] text-[#D1FAE5]">
                  {{ f.umur }} th · {{ f.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3-Column Bento Info Deck: Syarat | Jadwal | Penanggung Jawab -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5 items-start">
        <!-- Syarat & Ketentuan -->
        <section class="info-section h-full">
          <h2 class="text-[15px] font-semibold mb-3.5 text-[#11221C] flex items-center gap-2">
            <i class="fas fa-clipboard-list text-[#0B4F3A]" aria-hidden="true" />
            <span>Syarat &amp; Ketentuan</span>
          </h2>
          <div v-if="cleanedSyarat.length === 0" class="text-center py-5 text-[#5A6E66] text-xs bg-[#F5F8F6] rounded-2xl">
            Tidak ada syarat khusus — terbuka bagi warga sesuai kategori usia.
          </div>
          <ul v-else class="space-y-2.5 text-sm text-[#475B53] list-none p-0 m-0 leading-relaxed">
            <li v-for="(s, i) in cleanedSyarat" :key="i" class="flex items-start gap-2.5">
              <span class="w-5 h-5 rounded-full bg-[#E3F2EC] text-[#0B4F3A] flex items-center justify-center text-[10px] font-semibold mt-0.5 flex-shrink-0" aria-hidden="true">
                {{ String(i + 1).padStart(2, "0") }}
              </span>
              <span>{{ s }}</span>
            </li>
          </ul>
        </section>

        <!-- Jadwal Pelaksanaan -->
        <section class="info-section h-full">
          <h2 class="text-[15px] font-semibold mb-3.5 text-[#11221C] flex items-center gap-2">
            <i class="far fa-calendar text-[#0B4F3A]" aria-hidden="true" />
            <span>Jadwal Pelaksanaan</span>
          </h2>
          <div v-if="withJadwal.length === 0" class="text-center py-5 text-[#5A6E66] text-xs bg-[#F5F8F6] rounded-2xl">
            Jadwal pelaksanaan belum diumumkan panitia.
          </div>
          <div v-else class="space-y-2.5">
            <div
              v-for="g in withJadwal"
              :key="g.publicName"
              class="p-3.5 bg-[#F5F8F6] border border-[#D6E2DC] rounded-2xl"
            >
              <div class="text-[11px] font-semibold text-[#C8321A] uppercase tracking-wide mb-0.5">{{ g.publicName }}</div>
              <template v-if="g.jadwals.every((j) => j.tanggal === g.jadwals[0].tanggal)">
                <div class="font-semibold text-sm text-[#11221C]">
                  {{ formatTanggalLomba(g.jadwals[0].tanggal, "weekday-long") }}
                </div>
              </template>
              <template v-else>
                <div class="font-semibold text-sm text-[#11221C] flex flex-col gap-0.5">
                  <span v-for="t in Array.from(new Set(g.jadwals.map((j) => j.tanggal)))" :key="t">
                    {{ formatTanggalLomba(t, "weekday-long") }}
                  </span>
                </div>
              </template>
              <div
                v-if="Array.from(new Set(g.jadwals.map((j) => j.jam).filter((j): j is string => !!j))).length > 0"
                class="text-xs text-[#475B53] mt-0.5"
              >
                Pukul {{ Array.from(new Set(g.jadwals.map((j) => j.jam).filter((j): j is string => !!j))).join(", ") }} WIB
              </div>
            </div>
          </div>
        </section>

        <!-- Penanggung Jawab -->
        <section class="info-section h-full">
          <h2 class="text-[15px] font-semibold mb-3.5 text-[#11221C] flex items-center gap-2">
            <i class="fas fa-user-tie text-[#0B4F3A]" aria-hidden="true" />
            <span>Penanggung Jawab (PJ)</span>
          </h2>
          <div v-if="pjGroups.length === 0" class="text-center py-5 text-[#5A6E66] text-xs bg-[#F5F8F6] rounded-2xl">
            Belum ada PJ yang ditugaskan.
          </div>
          <div v-else class="space-y-3">
            <div v-for="g in pjGroups" :key="g.publicName" class="border border-[#D6E2DC] rounded-2xl overflow-hidden">
              <div
                class="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide flex items-center justify-between"
                :style="pjHeaderStyle(g.sampleKat)"
              >
                <span>{{ g.publicName }}</span>
                <span class="normal-case opacity-85">{{ g.pjs.length }} PJ</span>
              </div>
              <div class="divide-y divide-[#EBF2EE]">
                <div v-for="(pj, pjIdx) in g.pjs" :key="pjIdx" class="flex items-center gap-3 p-3 bg-white">
                  <div class="w-9 h-9 rounded-full bg-[#0B4F3A] text-white flex items-center justify-center font-semibold text-xs flex-shrink-0" aria-hidden="true">
                    {{ getInitials(pj.nama) }}
                  </div>
                  <div class="flex-1 min-w-0 leading-snug">
                    <div class="font-semibold text-sm text-[#11221C] truncate">{{ pj.nama }}</div>
                    <div v-if="pj.kontak" class="text-xs text-[#5A6E66] truncate">{{ pj.kontak }}</div>
                  </div>
                  <a
                    v-if="toWaUrl(pj.kontak)"
                    :href="toWaUrl(pj.kontak)!"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B4F3A] hover:bg-[#063325] text-white rounded-full text-xs font-semibold transition-colors no-underline"
                    :aria-label="`Chat WhatsApp ${pj.nama}`"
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

      <!-- Peserta Terdaftar Roster -->
      <section class="info-section">
        <div class="flex items-center justify-between gap-2 mb-4 flex-wrap">
          <h2 class="text-[15px] font-semibold text-[#11221C] flex items-center gap-2">
            <i class="fas fa-users text-[#0B4F3A]" aria-hidden="true" />
            <span>Peserta Terdaftar</span>
          </h2>
          <span class="status-badge status-approved tabular-nums">
            <i class="fas fa-check-circle text-[10px]" aria-hidden="true" />
            <span>{{ data?.totalPeserta ?? 0 }} Disetujui</span>
          </span>
        </div>

        <div v-if="sectionsEnriched.length === 0" class="text-center py-8 bg-[#F5F8F6] rounded-2xl border border-dashed border-[#D6E2DC]">
          <p class="text-sm font-semibold text-[#11221C] mb-1">Belum ada peserta terdaftar</p>
          <p class="text-xs text-[#5A6E66]">
            {{ canRegister ? "Jadilah warga pertama yang mendaftar lomba ini." : "Daftar peserta akan muncul setelah diverifikasi panitia." }}
          </p>
        </div>

        <div v-else class="space-y-4">
          <div
            v-for="sec in sectionsEnriched"
            :key="sec.key"
            class="rounded-2xl border overflow-hidden"
            :style="{ background: sec.tintBg, borderColor: sec.borderColor }"
          >
            <div class="px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
              <div class="flex items-center gap-2.5 min-w-0">
                <div
                  class="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-white border border-[#D6E2DC]"
                  :style="{ color: sec.accentText }"
                  aria-hidden="true"
                >
                  <i class="text-sm" :class="sec.icon" />
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <h3 class="text-sm font-semibold text-[#11221C]">{{ sec.title }}</h3>
                    <span class="text-xs text-[#475B53]">· {{ sec.rangeLabel }}</span>
                  </div>
                  <div v-if="sec.earliestJadwal" class="text-xs text-[#475B53] mt-0.5">
                    {{ formatTanggalLomba(sec.earliestJadwal.tanggal, "weekday-long") }}
                    <span v-if="sec.earliestJadwal.jam"> · {{ sec.earliestJadwal.jam }} WIB</span>
                  </div>
                </div>
              </div>
              <span
                class="text-xs font-semibold bg-white px-3 py-1 rounded-full border border-[#D6E2DC] tabular-nums"
                :style="{ color: sec.accentText }"
              >
                {{ sec.totalCount }} peserta
              </span>
            </div>

            <div class="p-3 pt-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div
                v-for="(p, i) in visiblePeserta(sec)"
                :key="`${sec.key}-${i}`"
                class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white border border-[#D6E2DC]"
              >
                <div
                  class="w-8 h-8 rounded-full flex items-center justify-center font-semibold text-xs flex-shrink-0 text-white"
                  :style="{ background: sec.accentText }"
                  aria-hidden="true"
                >
                  {{ getInitials(p.nama) }}
                </div>
                <div class="flex-1 min-w-0 leading-tight">
                  <div class="text-sm font-semibold text-[#11221C] truncate">{{ p.nama }}</div>
                  <div class="text-xs text-[#5A6E66] mt-0.5">
                    {{ p.umur }} th · {{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
                    <span v-if="p.jadwalJam"> · {{ p.jadwalJam }}</span>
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

        <p v-if="sectionsEnriched.length > 0" class="text-xs text-[#5A6E66] text-center mt-4">
          Peserta tampil di daftar ini setelah pendaftaran diverifikasi panitia.
        </p>
      </section>
    </main>

    <!-- Sticky Mobile Bottom Registration Dock -->
    <Teleport to="body">
      <div v-if="canRegister" class="form-progress md:hidden">
        <div class="flex items-center gap-3 max-w-[600px] mx-auto">
          <div class="flex-1 min-w-0">
            <div class="text-[11px] font-semibold text-[#0B4F3A]">Pendaftaran Gratis</div>
            <div class="text-sm font-semibold text-[#11221C] truncate">{{ data?.totalPeserta ?? 0 }} Disetujui</div>
          </div>
          <NuxtLink
            :to="`/lomba/daftar/${l.id}`"
            class="btn btn-primary btn-sm !px-5 flex-shrink-0 no-underline"
          >
            <span>Daftar Lomba Ini</span>
            <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>
    </Teleport>
  </div>
</template>
