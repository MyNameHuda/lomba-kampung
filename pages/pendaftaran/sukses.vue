<script setup lang="ts">
// Public success page — status-aware Merdeka ticket card with real PNG download
// via useExportPng(), 1-tap copy Nomor, Web Share, and quick repeat-registration CTA.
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
  const shareUrl =
    typeof window !== "undefined" ? window.location.href : "";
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
    <header class="app-header">
      <div class="header-content header-content-wide">
        <NuxtLink
          to="/"
          class="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center flex-shrink-0 transition-colors"
          aria-label="Kembali ke daftar lomba"
        >
          <i class="fas fa-arrow-left" aria-hidden="true" />
        </NuxtLink>
        <div class="logo flex-1 justify-center">
          <img
            src="/logo.webp"
            alt="Logo IPPeKa"
            width="26"
            height="26"
            class="w-6 h-6 rounded-full object-cover bg-white/15 flex-shrink-0"
          />
          <span class="text-base font-extrabold">{{ data?.cfg?.appName || "Lomba Kampung" }}</span>
        </div>
        <span class="w-11 flex-shrink-0" aria-hidden="true" />
      </div>
    </header>

    <main class="app-content max-w-[600px] mx-auto w-full">
      <!-- Error loading receipt -->
      <StateError
        v-if="error"
        title="Gagal Memuat Bukti Pendaftaran"
        message="Tidak dapat memeriksa nomor pendaftaran Anda saat ini."
        :retrying="pending"
        @retry="() => refresh()"
      />

      <template v-else-if="hasNomor">
        <!-- Status-aware banner -->
        <div v-if="!pendaftar" class="bg-white border border-amber-200 rounded-2xl p-6 text-center shadow-sm">
          <div class="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-3 text-2xl" aria-hidden="true">
            <i class="fas fa-magnifying-glass" />
          </div>
          <h1 class="text-xl font-extrabold text-[#111827] mb-1">Nomor Tidak Ditemukan</h1>
          <p class="text-sm text-[#4B5563]">
            Data untuk nomor <strong class="font-mono text-[#111827]">{{ nomor }}</strong> tidak ditemukan. Periksa kembali nomor atau hubungi panitia lomba.
          </p>
        </div>

        <div v-else-if="isRejected" class="bg-white border border-red-200 rounded-2xl p-6 text-center shadow-sm">
          <div class="w-14 h-14 rounded-2xl bg-red-50 text-primary flex items-center justify-center mx-auto mb-3 text-2xl" aria-hidden="true">
            <i class="fas fa-circle-xmark" />
          </div>
          <h1 class="text-xl font-extrabold text-[#991B1B] mb-1">Pendaftaran Ditolak</h1>
          <p class="text-sm text-[#4B5563]">
            Pendaftaran ini tidak disetujui panitia. Silakan hubungi PJ lomba untuk informasi lebih lanjut.
          </p>
        </div>

        <div v-else class="celebrate-banner">
          <div class="celebrate-trophy anim-float" aria-hidden="true">🏆</div>
          <h1 class="celebrate-title">
            {{ isApproved ? "Pendaftaran Disetujui!" : "Pendaftaran Berhasil!" }}
          </h1>
          <p class="celebrate-subtitle">
            Simpan kartu peserta di bawah ini dan tunjukkan saat hari perlombaan.
          </p>
        </div>

        <!-- Event-ticket style Kartu Peserta -->
        <div
          v-if="pendaftar"
          ref="cardRef"
          class="kartu-peserta w-full max-w-[430px] mx-auto mt-6 bg-white rounded-2xl shadow-lg overflow-hidden border-2 border-primary"
        >
          <div class="bg-gradient-to-br from-[#D91B1B] to-[#9D1010] text-white px-4 py-3.5 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-xs font-extrabold tracking-wide min-w-0">
              <img src="/logo.webp" alt="Logo IPPeKa" width="22" height="22" class="w-5 h-5 rounded-full object-cover bg-white flex-shrink-0" />
              <span class="truncate">KARTU PESERTA</span>
            </div>
            <span class="bg-[#FEF3C7] text-[#78350F] px-2.5 py-0.5 rounded-full text-[11px] font-extrabold flex-shrink-0">
              {{ data?.cfg?.tahunAktif || "HUT RI" }}
            </span>
          </div>

          <div class="p-5 relative">
            <div class="flex items-start justify-between gap-2 mb-3.5">
              <div>
                <div class="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider">Nomor Pendaftaran</div>
                <div class="font-mono text-xl font-extrabold text-primary tracking-tight mt-0.5">{{ nomor }}</div>
              </div>
              <button
                type="button"
                class="print:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[#374151] transition-colors flex-shrink-0"
                @click="copyNomor"
              >
                <i class="fas" :class="copiedNomor ? 'fa-check text-[#15803D]' : 'fa-copy'" aria-hidden="true" />
                <span>{{ copiedNomor ? "Tersalin" : "Salin" }}</span>
              </button>
            </div>

            <!-- Perforated ticket divider with side notches -->
            <div class="relative border-t-2 border-dashed border-[#E5E7EB] my-4 -mx-5">
              <span class="absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#FDF6F6] border-r border-[#E5E7EB]" aria-hidden="true" />
              <span class="absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#FDF6F6] border-l border-[#E5E7EB]" aria-hidden="true" />
            </div>

            <h2 class="text-lg font-extrabold text-[#111827] mb-3.5 break-words leading-snug">
              {{ pendaftar.nama }}
            </h2>

            <dl class="flex flex-col gap-2.5 text-xs leading-relaxed">
              <div class="flex justify-between gap-3">
                <dt class="text-[#6B7280] font-medium flex-shrink-0">Lomba</dt>
                <dd class="font-bold text-[#111827] text-right break-words">
                  <span aria-hidden="true">{{ data?.lomba?.emoji }}</span> {{ data?.lomba?.nama }}
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-[#6B7280] font-medium flex-shrink-0">Kategori &amp; Usia</dt>
                <dd class="font-bold text-[#111827] text-right">
                  {{ data?.kategori ? displayKategoriName(data.kategori.id, { nama: data.kategori.nama }) : "" }} ({{ pendaftar.umur }} th)
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-[#6B7280] font-medium flex-shrink-0">Jenis Kelamin</dt>
                <dd class="font-bold text-[#111827] text-right">
                  {{ pendaftar.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
                </dd>
              </div>
              <div class="flex justify-between gap-3 items-center pt-1 border-t border-[#F3F4F6]">
                <dt class="text-[#6B7280] font-medium flex-shrink-0">Status</dt>
                <dd>
                  <span v-if="isApproved" class="status-badge status-approved">
                    <i class="fas fa-check-circle" aria-hidden="true" /> Disetujui
                  </span>
                  <span v-else-if="isRejected" class="status-badge status-rejected">
                    <i class="fas fa-circle-xmark" aria-hidden="true" /> Ditolak
                  </span>
                  <span v-else class="status-badge status-pending">
                    <i class="fas fa-clock" aria-hidden="true" /> Menunggu Verifikasi
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          <div class="bg-[#F9FAFB] px-4 py-3 text-center text-[11px] font-medium text-[#4B5563] border-t border-[#E5E7EB]">
            Panitia 17 Agustus {{ data?.cfg?.kampungName || "Kampung Kadu Jaya" }}
          </div>
        </div>

        <!-- Primary & secondary actions -->
        <div v-if="pendaftar" class="w-full max-w-[430px] mx-auto mt-5 space-y-2.5">
          <div class="flex gap-2">
            <button
              type="button"
              class="btn btn-primary flex-1"
              :disabled="exporting"
              @click="downloadCardPng"
            >
              <i class="fas" :class="exporting ? 'fa-spinner fa-spin' : 'fa-download'" aria-hidden="true" />
              <span>{{ exporting ? "Menyimpan..." : "Simpan Kartu (PNG)" }}</span>
            </button>
            <button
              type="button"
              class="btn btn-secondary px-3.5"
              aria-label="Bagikan bukti pendaftaran"
              title="Bagikan"
              @click="doShare"
            >
              <i class="fas fa-share-nodes" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="btn btn-secondary px-3.5"
              aria-label="Cetak kartu peserta"
              title="Cetak"
              @click="doPrint"
            >
              <i class="fas fa-print" aria-hidden="true" />
            </button>
          </div>

          <!-- Helpful follow-up navigation for parents registering multiple children -->
          <div v-if="data?.lomba" class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <NuxtLink :to="`/lomba/daftar/${data.lomba.id}`" class="btn btn-secondary btn-sm no-underline">
              <i class="fas fa-user-plus" aria-hidden="true" />
              <span>Daftar Peserta Lain</span>
            </NuxtLink>
            <NuxtLink :to="`/lomba/${data.lomba.id}`" class="btn btn-secondary btn-sm no-underline">
              <i class="fas fa-calendar-day" aria-hidden="true" />
              <span>Detail &amp; Jadwal Lomba</span>
            </NuxtLink>
          </div>
        </div>

        <!-- Next steps -->
        <div v-if="pendaftar && !isRejected" class="notice notice-info mt-5 max-w-[430px] mx-auto">
          <i class="fas fa-circle-info" aria-hidden="true" />
          <div>
            <strong>Langkah selanjutnya:</strong>
            <ol class="m-0 mt-1 pl-4 text-xs leading-relaxed space-y-0.5">
              <li>Tunggu panitia memverifikasi pendaftaran Anda</li>
              <li>Cek jadwal &amp; kontak PJ di halaman detail lomba</li>
              <li>Tunjukkan kartu peserta ini di lokasi lomba</li>
            </ol>
          </div>
        </div>
      </template>

      <template v-else>
        <!-- Neutral empty state when opened without ?nomor= -->
        <div class="bg-white border border-[#E6E9EF] rounded-2xl p-6 sm:p-8 text-center shadow-sm max-w-[440px] mx-auto">
          <div class="w-16 h-16 rounded-2xl bg-[#FFF5F5] border border-[#FECACA] text-3xl flex items-center justify-center mx-auto mb-3" aria-hidden="true">
            🎟️
          </div>
          <h1 class="text-xl font-extrabold text-[#111827] mb-1.5">Bukti Pendaftaran</h1>
          <p class="text-sm text-[#4B5563] leading-relaxed mb-5">
            Halaman ini menampilkan kartu peserta setelah Anda mengisi formulir pendaftaran lomba. Pilih lomba dari beranda untuk mulai mendaftar.
          </p>
          <NuxtLink to="/" class="btn btn-primary w-full no-underline">
            <i class="fas fa-trophy" aria-hidden="true" />
            <span>Lihat Daftar Lomba</span>
          </NuxtLink>
        </div>
      </template>

      <div v-if="hasNomor || error" class="text-center mt-6">
        <NuxtLink to="/" class="btn btn-ghost btn-sm inline-flex no-underline">
          <i class="fas fa-arrow-left" aria-hidden="true" />
          <span>Kembali ke Daftar Lomba</span>
        </NuxtLink>
      </div>
    </main>
  </div>
</template>
