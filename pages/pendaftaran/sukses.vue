<script setup lang="ts">
// Public success page — Concept B Zamrud Nusantara Boarding-Pass Ticket.
// Horizontal on desktop, vertical on mobile, deterministic SVG QR motif,
// PNG download via useExportPng(), 1-tap copy Nomor, Web Share, Print,
// repeat-registration CTA, plus quick Nomor lookup when opened without ?nomor=.
import { displayKategoriName } from "~/utils/format";
import { useNotify } from "~/composables/useNotify";
import { useExportPng } from "~/composables/useExportPng";

const route = useRoute();
const notify = useNotify();
const { downloadElementAsPng } = useExportPng();
const exporting = ref(false);
const nomor = computed(() => (route.query.nomor as string) || "");
const hasNomor = computed(() => nomor.value.length > 0);
const requestFetch = useRequestFetch();
const cardRef = ref<HTMLElement | null>(null);
const copiedNomor = ref(false);
const lookupNomor = ref("");

type SuksesResponse = {
  pendaftar: { id: number; nomor?: string; nama: string; umur: number; jenisKelamin: "L" | "P"; status?: string } | null;
  lomba: { id: number; nama: string; emoji: string } | null;
  kategori: { id: string; nama: string } | null;
  cfg: { appName: string; kampungName: string; tahunAktif: string } | null;
};

const { data, pending, error, refresh } = await useAsyncData<SuksesResponse | null>(
  () => `pendaftar-sukses-${nomor.value}`,
  async () => {
    if (!hasNomor.value) return null;
    return await requestFetch<SuksesResponse>(
      `/api/public/pendaftar-sukses/${encodeURIComponent(nomor.value)}`,
      { credentials: "include" }
    );
  },
  { watch: [nomor] }
);

const pendaftar = computed(() => data.value?.pendaftar ?? null);
const isRejected = computed(() => pendaftar.value?.status === "ditolak");
const isApproved = computed(() => pendaftar.value?.status === "disetujui");

useHead(() => ({
  title:
    hasNomor.value && pendaftar.value && !isRejected.value
      ? `Pendaftaran Berhasil — ${data.value?.cfg?.appName || "Lomba Kampung"}`
      : `Bukti Pendaftaran — ${data.value?.cfg?.appName || "Lomba Kampung"}`,
}));

// Deterministic decorative QR bit pattern keyed to registration nomor (for boarding pass visual)
const qrBits = computed(() => {
  const seedStr = nomor.value || "LMB-2026";
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const cells: Array<{ x: number; y: number; accent: boolean }> = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      // Reserve finder corners
      if ((r < 2 && c < 2) || (r < 2 && c > 2) || (r > 2 && c < 2)) continue;
      h = Math.imul(h ^ (r * 7 + c * 13 + 31), 16777619);
      if ((h >>> 0) % 2 === 0 || (r === 2 && c === 2)) {
        cells.push({ x: 12 + c * 10, y: 12 + r * 10, accent: r === 2 && c === 2 });
      }
    }
  }
  return cells;
});

async function submitLookup() {
  const cleaned = lookupNomor.value.trim().toUpperCase();
  if (!cleaned) {
    notify.warning("Masukkan nomor pendaftaran (contoh: LMB-2026-0001)");
    return;
  }
  await navigateTo(`/pendaftaran/sukses?nomor=${encodeURIComponent(cleaned)}`);
}

async function copyNomor() {
  if (!nomor.value || typeof navigator === "undefined" || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(nomor.value);
    copiedNomor.value = true;
    notify.success("Nomor pendaftaran disalin");
    setTimeout(() => {
      copiedNomor.value = false;
    }, 2000);
  } catch {
    notify.error("Gagal menyalin nomor. Silakan salin manual.");
  }
}

async function downloadCardPng() {
  if (!cardRef.value || exporting.value) return;
  exporting.value = true;
  try {
    const safeNomor = nomor.value.replace(/[^a-zA-Z0-9_-]/g, "") || "peserta";
    await downloadElementAsPng(cardRef.value, `kartu-${safeNomor}.png`);
    notify.success("Kartu peserta berhasil disimpan sebagai gambar PNG");
  } catch {
    notify.error("Gagal menyimpan gambar — coba gunakan tombol Cetak");
  } finally {
    exporting.value = false;
  }
}

function doPrint() {
  if (typeof window !== "undefined") window.print();
}

async function doShare() {
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const text = `Bukti pendaftaran lomba ${data.value?.lomba?.nama || ""} di ${data.value?.cfg?.appName || "Lomba Kampung"} — Nomor: ${nomor.value}`;
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title: "Kartu Peserta Lomba Kampung",
        text,
        url: shareUrl,
      });
    } catch {
      // User cancelled native share sheet
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
    notify.success("Link bukti pendaftaran disalin ke clipboard");
  } catch {
    notify.error("Browser tidak mendukung salin otomatis");
  }
}
</script>

<template>
  <div class="mobile-page">
    <!-- Crisp Top Bar -->
    <header class="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D6E2DC]">
      <div class="max-w-[1040px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <NuxtLink
          to="/"
          class="btn btn-secondary btn-sm no-underline flex-shrink-0"
          aria-label="Kembali ke beranda"
        >
          <i class="fas fa-arrow-left text-[11px]" aria-hidden="true" />
          <span>Beranda</span>
        </NuxtLink>
        <div class="flex items-center gap-2 min-w-0">
          <img
            src="/logo.webp"
            alt="Logo IPPeKa"
            width="24"
            height="24"
            class="w-6 h-6 rounded-full object-cover ring-1 ring-[#D6E2DC] flex-shrink-0"
          />
          <span class="text-sm font-semibold text-[#11221C] truncate">
            Bukti Pendaftaran · {{ data?.cfg?.appName || "Lomba Kampung" }}
          </span>
        </div>
        <span
          v-if="pendaftar"
          class="status-badge flex-shrink-0 hidden sm:inline-flex"
          :class="isApproved ? 'status-approved' : isRejected ? 'status-rejected' : 'status-pending'"
        >
          {{ isApproved ? "Disetujui" : isRejected ? "Ditolak" : "Menunggu" }}
        </span>
        <span v-else class="w-16 flex-shrink-0 hidden sm:block" aria-hidden="true" />
      </div>
    </header>

    <main class="app-content max-w-[820px] mx-auto w-full space-y-6">
      <!-- Error loading receipt -->
      <StateError
        v-if="error"
        title="Gagal Memuat Bukti Pendaftaran"
        message="Tidak dapat memeriksa nomor pendaftaran Anda saat ini."
        :retrying="pending"
        @retry="() => refresh()"
      />

      <template v-else-if="hasNomor">
        <!-- Not Found -->
        <div v-if="!pendaftar" class="bg-white border border-[#F4D58D] rounded-[24px] p-6 sm:p-8 text-center shadow-sm max-w-md mx-auto">
          <div class="w-14 h-14 rounded-2xl bg-[#FEF6E4] text-[#9A5804] flex items-center justify-center mx-auto mb-3 text-2xl" aria-hidden="true">
            <i class="fas fa-magnifying-glass" />
          </div>
          <h1 class="text-xl font-semibold text-[#11221C] mb-1">Nomor Tidak Ditemukan</h1>
          <p class="text-sm text-[#475B53] mb-5">
            Data untuk nomor <strong class="font-mono text-[#11221C]">{{ nomor }}</strong> tidak ditemukan. Periksa kembali nomor atau hubungi panitia lomba.
          </p>
          <NuxtLink to="/pendaftaran/sukses" class="btn btn-secondary btn-sm no-underline">
            <i class="fas fa-magnifying-glass" aria-hidden="true" />
            <span>Cari Nomor Lain</span>
          </NuxtLink>
        </div>

        <!-- Rejected -->
        <div v-else-if="isRejected" class="bg-white border border-[#F2C4B8] rounded-[24px] p-6 text-center shadow-sm max-w-lg mx-auto">
          <div class="w-14 h-14 rounded-2xl bg-[#FDF0EC] text-[#C8321A] flex items-center justify-center mx-auto mb-3 text-2xl" aria-hidden="true">
            <i class="fas fa-circle-xmark" />
          </div>
          <h1 class="text-xl font-semibold text-[#C8321A] mb-1">Pendaftaran Ditolak</h1>
          <p class="text-sm text-[#475B53]">
            Pendaftaran ini tidak disetujui panitia. Silakan hubungi PJ lomba untuk informasi lebih lanjut.
          </p>
        </div>

        <!-- Success Heading -->
        <div v-else class="text-center space-y-2 pt-2">
          <span class="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E3F2EC] text-[#0B4F3A] text-xs font-semibold">
            <i class="fas fa-circle-check text-[11px]" aria-hidden="true" />
            <span>{{ isApproved ? "Pendaftaran Resmi Disetujui" : "Pendaftaran Berhasil Tercatat" }}</span>
          </span>
          <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#11221C]">
            {{ isApproved ? "Kartu Peserta Resmi Anda" : "Simpan Kartu Peserta Anda" }}
          </h1>
          <p class="text-sm text-[#475B53] max-w-lg mx-auto">
            Unduh kartu boarding-pass di bawah sebagai gambar PNG dan tunjukkan saat daftar ulang di meja panitia.
          </p>
        </div>

        <!-- Concept B Boarding-Pass Ticket (Horizontal Desktop / Vertical Mobile, html2canvas safe) -->
        <div
          v-if="pendaftar"
          ref="cardRef"
          class="kartu-peserta w-full bg-white rounded-[24px] shadow-md overflow-hidden border border-[#D6E2DC]"
        >
          <div class="flex flex-col md:flex-row">
            <!-- Left / Main Pass Section -->
            <div class="flex-1 flex flex-col">
              <!-- Emerald Ticket Header -->
              <div class="bg-[#0B4F3A] text-white px-5 py-4 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/logo.webp"
                    alt="Logo IPPeKa"
                    width="32"
                    height="32"
                    class="w-8 h-8 rounded-full object-cover bg-white ring-1 ring-white/25 flex-shrink-0"
                  />
                  <div class="min-w-0">
                    <div class="text-xs font-semibold tracking-wider uppercase truncate">
                      KARTU PESERTA RESMI
                    </div>
                    <div class="text-[11px] text-[#D1FAE5] truncate">
                      {{ data?.cfg?.tahunAktif || "HUT RI ke-81" }} · {{ data?.cfg?.kampungName || "Kampung Kadu Jaya" }}
                    </div>
                  </div>
                </div>
                <span
                  class="px-3 py-1 rounded-full text-[11px] font-semibold flex-shrink-0"
                  :class="
                    isApproved
                      ? 'bg-[#E3F2EC] text-[#0B4F3A]'
                      : isRejected
                        ? 'bg-[#FDF0EC] text-[#C8321A]'
                        : 'bg-[#F4B63D] text-[#11221C]'
                  "
                >
                  {{ isApproved ? "Disetujui" : isRejected ? "Ditolak" : "Menunggu Verifikasi" }}
                </span>
              </div>

              <!-- White Pass Details Body -->
              <div class="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5 bg-white">
                <div>
                  <div class="text-[11px] font-semibold uppercase tracking-wider text-[#5A6E66]">
                    Nama Peserta Terdaftar
                  </div>
                  <h2 class="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#11221C] mt-1 break-words leading-snug">
                    {{ pendaftar.nama }}
                  </h2>
                </div>

                <dl class="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EBF2EE] text-xs">
                  <div>
                    <dt class="text-[#5A6E66] font-medium">Cabang Lomba</dt>
                    <dd class="font-semibold text-[#11221C] text-sm mt-0.5 break-words">
                      <span aria-hidden="true">{{ data?.lomba?.emoji }}</span> {{ data?.lomba?.nama }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[#5A6E66] font-medium">Kategori &amp; Usia</dt>
                    <dd class="font-semibold text-[#11221C] text-sm mt-0.5">
                      {{ data?.kategori ? displayKategoriName(data.kategori.id, { nama: data.kategori.nama }) : "" }} · {{ pendaftar.umur }} th
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[#5A6E66] font-medium">Jenis Kelamin</dt>
                    <dd class="font-semibold text-[#11221C] text-sm mt-0.5">
                      {{ pendaftar.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <!-- Right / Bottom Vermilion-Soft QR Stub -->
            <div class="md:w-[240px] bg-[#FDF0EC] border-t-2 md:border-t-0 md:border-l-2 border-dashed border-[#D6E2DC] p-5 sm:p-6 flex flex-row md:flex-col items-center justify-between md:justify-center gap-4 text-left md:text-center">
              <div class="space-y-1 flex-1 md:flex-none">
                <div class="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#C8321A]">
                  Kode Tiket Check-in
                </div>
                <div class="font-mono text-base sm:text-lg font-semibold text-[#11221C] tracking-tight">
                  {{ nomor }}
                </div>
                <div class="text-[11px] text-[#475B53]">
                  Tunjukkan saat daftar ulang
                </div>
                <button
                  type="button"
                  class="print-hide mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border border-[#F2C4B8] bg-white hover:bg-[#FDF0EC] text-[#C8321A] transition-colors cursor-pointer"
                  @click="copyNomor"
                >
                  <i class="fas" :class="copiedNomor ? 'fa-check text-[#0B4F3A]' : 'fa-copy'" aria-hidden="true" />
                  <span>{{ copiedNomor ? "Tersalin" : "Salin Kode" }}</span>
                </button>
              </div>

              <!-- Deterministic Vector QR Tile -->
              <div class="w-[76px] h-[76px] rounded-xl bg-white border border-[#D6E2DC] p-1.5 flex items-center justify-center flex-shrink-0" aria-hidden="true">
                <svg viewBox="0 0 72 72" class="w-full h-full">
                  <rect x="6" y="6" width="16" height="16" rx="3" fill="none" stroke="#11221C" stroke-width="3.5" />
                  <rect x="11" y="11" width="6" height="6" rx="1" fill="#11221C" />
                  <rect x="50" y="6" width="16" height="16" rx="3" fill="none" stroke="#11221C" stroke-width="3.5" />
                  <rect x="55" y="11" width="6" height="6" rx="1" fill="#11221C" />
                  <rect x="6" y="50" width="16" height="16" rx="3" fill="none" stroke="#11221C" stroke-width="3.5" />
                  <rect x="11" y="55" width="6" height="6" rx="1" fill="#11221C" />
                  <rect
                    v-for="(bit, idx) in qrBits"
                    :key="idx"
                    :x="bit.x"
                    :y="bit.y"
                    width="7"
                    height="7"
                    rx="1"
                    :fill="bit.accent ? '#C8321A' : '#11221C'"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        <!-- Primary & Secondary Actions -->
        <div v-if="pendaftar" class="print-hide space-y-3">
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <button
              type="button"
              class="btn btn-primary sm:px-7"
              :disabled="exporting"
              @click="downloadCardPng"
            >
              <i class="fas" :class="exporting ? 'fa-spinner fa-spin' : 'fa-download'" aria-hidden="true" />
              <span>{{ exporting ? "Menyimpan..." : "Simpan Kartu Peserta (PNG)" }}</span>
            </button>
            <div class="grid grid-cols-2 sm:flex gap-2">
              <button
                type="button"
                class="btn btn-secondary"
                aria-label="Bagikan bukti pendaftaran"
                @click="doShare"
              >
                <i class="fas fa-share-nodes text-xs" aria-hidden="true" />
                <span>Bagikan</span>
              </button>
              <button
                type="button"
                class="btn btn-secondary"
                aria-label="Cetak kartu peserta"
                @click="doPrint"
              >
                <i class="fas fa-print text-xs" aria-hidden="true" />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          <div v-if="data?.lomba" class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <NuxtLink :to="`/lomba/daftar/${data.lomba.id}`" class="btn btn-emerald-soft btn-sm no-underline">
              <i class="fas fa-user-plus text-[11px]" aria-hidden="true" />
              <span>+ Daftar Peserta Lain</span>
            </NuxtLink>
            <NuxtLink :to="`/lomba/${data.lomba.id}`" class="btn btn-secondary btn-sm no-underline">
              <i class="fas fa-calendar-day text-[11px]" aria-hidden="true" />
              <span>Detail &amp; Jadwal Lomba</span>
            </NuxtLink>
          </div>
        </div>

        <!-- 3-Step Next Guide -->
        <div v-if="pendaftar && !isRejected" class="print-hide grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="bg-white border border-[#D6E2DC] rounded-2xl p-4">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F3A] mb-1">Langkah 01</div>
            <div class="text-sm font-semibold text-[#11221C]">Tunggu Verifikasi Panitia</div>
            <p class="text-xs text-[#475B53] mt-1 m-0">Status peserta berubah menjadi Disetujui setelah dikonfirmasi panitia IPEKA.</p>
          </div>
          <div class="bg-white border border-[#D6E2DC] rounded-2xl p-4">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F3A] mb-1">Langkah 02</div>
            <div class="text-sm font-semibold text-[#11221C]">Cek Jadwal &amp; Kontak PJ</div>
            <p class="text-xs text-[#475B53] mt-1 m-0">Datang 15 menit sebelum waktu lomba sesuai jadwal di halaman detail lomba.</p>
          </div>
          <div class="bg-white border border-[#D6E2DC] rounded-2xl p-4">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F3A] mb-1">Langkah 03</div>
            <div class="text-sm font-semibold text-[#11221C]">Tunjukkan Kartu di Lokasi</div>
            <p class="text-xs text-[#475B53] mt-1 m-0">Perlihatkan kartu PNG ini di meja registrasi ulang untuk absensi cepat.</p>
          </div>
        </div>
      </template>

      <!-- Opened without ?nomor= : Quick Lookup + Browse CTA -->
      <template v-else>
        <div class="bg-white border border-[#D6E2DC] rounded-[24px] p-6 sm:p-8 text-center shadow-sm max-w-[480px] mx-auto">
          <div class="w-14 h-14 rounded-2xl bg-[#E3F2EC] text-[#0B4F3A] text-2xl flex items-center justify-center mx-auto mb-3.5" aria-hidden="true">
            <i class="fas fa-ticket" />
          </div>
          <h1 class="text-xl font-semibold text-[#11221C] mb-1.5">Cek Bukti &amp; Kartu Peserta</h1>
          <p class="text-sm text-[#475B53] leading-relaxed mb-5">
            Masukkan nomor pendaftaran Anda untuk melihat status verifikasi atau mengunduh ulang kartu peserta.
          </p>
          <form class="space-y-3 text-left" @submit.prevent="submitLookup">
            <label for="lookup-nomor" class="label">Nomor Pendaftaran</label>
            <input
              id="lookup-nomor"
              v-model="lookupNomor"
              type="text"
              placeholder="Contoh: LMB-2026-0001"
              class="input font-mono uppercase"
              autocomplete="off"
            />
            <button type="submit" class="btn btn-emerald w-full">
              <i class="fas fa-magnifying-glass text-xs" aria-hidden="true" />
              <span>Cari Kartu Peserta</span>
            </button>
          </form>
          <div class="mt-5 pt-4 border-t border-[#EBF2EE]">
            <NuxtLink to="/" class="btn btn-secondary btn-sm w-full no-underline">
              <i class="fas fa-trophy text-xs" aria-hidden="true" />
              <span>Atau Lihat Daftar Lomba untuk Mendaftar</span>
            </NuxtLink>
          </div>
        </div>
      </template>
    </main>
  </div>
</template>
