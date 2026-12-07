<script setup lang="ts">
// Admin peserta per-lomba detail — uniform compact topbar, dedicated sleek mobile
// cards (name-first), semantic amber Undo-Hadir vs red Delete, bulk check-in, branded PNG.
import AdminShell from "~/components/AdminShell.vue";
import DownloadExcelButton from "~/components/DownloadExcelButton.vue";
import { useNotify } from "~/composables/useNotify";
import { useExportPng } from "~/composables/useExportPng";
import { formatTanggalCetak, groupKategoriByPublicName, shortNomor } from "~/utils/format";

type PesertaRow = {
  id: number;
  nomor: string;
  nama: string;
  umur: number;
  jenisKelamin: "L" | "P";
  kategori: string;
  kategoriColor: string;
  hadir: boolean;
};

const route = useRoute();
const lombaId = computed(() => Number(route.params.lombaId));

const { data, pending, error, refresh } = await useFetch<{
  lomba: { id: number; nama: string; emoji: string; status: string; faseEnabled: boolean };
  kats: Array<{ id: string; nama: string; colorBg: string; colorText: string; colorBorder: string }>;
  byKategori: Record<string, PesertaRow[]>;
}>(() => `/api/admin/peserta-detail/${lombaId.value}`, { credentials: "include" });

useHead(() => ({ title: `Peserta ${data.value?.lomba?.nama || ""} — Admin` }));

const sections = computed(() => {
  if (!data.value) return [];
  const byKat = data.value.byKategori;
  const katMap = new Map(data.value.kats.map((k) => [k.id, k] as const));
  const eligible = Object.keys(byKat);
  const groups = groupKategoriByPublicName(eligible, katMap);
  return groups.map((g) => {
    const flat = g.kategoriIds.flatMap((kid) => byKat[kid] || []);
    return {
      publicName: g.publicName,
      kategoriIds: g.kategoriIds,
      peserta: flat.sort((a, b) => a.umur - b.umur || a.nama.localeCompare(b.nama)),
    };
  });
});

const search = ref("");
const genderFilter = ref<"all" | "L" | "P">("all");
const statusFilter = ref<"all" | "hadir" | "absen">("all");

const filteredSections = computed(() => {
  const q = search.value.trim().toLowerCase();
  return sections.value
    .map((s) => ({
      ...s,
      peserta: s.peserta.filter((p) => {
        if (q && !(p.nama.toLowerCase().includes(q) || p.nomor.toLowerCase().includes(q))) return false;
        if (genderFilter.value !== "all" && p.jenisKelamin !== genderFilter.value) return false;
        if (statusFilter.value === "hadir" && !p.hadir) return false;
        if (statusFilter.value === "absen" && p.hadir) return false;
        return true;
      }),
    }))
    .filter((s) => s.peserta.length > 0);
});

const totalPeserta = computed(() => sections.value.reduce((sum, s) => sum + s.peserta.length, 0));
const totalHadir = computed(() =>
  sections.value.reduce((sum, s) => sum + s.peserta.filter((p) => p.hadir).length, 0)
);
const totalAbsen = computed(() => totalPeserta.value - totalHadir.value);
const filteredCount = computed(() =>
  filteredSections.value.reduce((sum, s) => sum + s.peserta.length, 0)
);
const filterActive = computed(
  () => search.value.trim() !== "" || genderFilter.value !== "all" || statusFilter.value !== "all"
);
const hadirPct = computed(() =>
  totalPeserta.value > 0 ? Math.round((totalHadir.value / totalPeserta.value) * 100) : 0
);

function sectionStats(peserta: PesertaRow[]) {
  const had = peserta.filter((p) => p.hadir).length;
  return { had, tot: peserta.length };
}

const notify = useNotify();
const busyId = ref<number | null>(null);

async function toggleHadir(p: PesertaRow) {
  if (busyId.value === p.id) return;
  busyId.value = p.id;
  const nextVal = !p.hadir;
  try {
    await $fetch(`/api/admin/pendaftar/${p.id}`, {
      method: "PATCH",
      body: { hadir: nextVal },
      credentials: "include",
    });
    // Optimistic local update before background refresh
    p.hadir = nextVal;
    notify.success(nextVal ? `${p.nama} ditandai hadir` : `Kehadiran ${p.nama} dibatalkan`);
    await refresh();
  } catch {
    notify.error("Gagal mengubah status kehadiran");
  } finally {
    busyId.value = null;
  }
}

async function deleteP(p: PesertaRow) {
  if (busyId.value === p.id) return;
  const ok = await notify.confirm({
    title: "Hapus Peserta",
    message: `Hapus "${p.nama}" dari lomba ini?\n\nData peserta tidak dapat dikembalikan.`,
    variant: "danger",
    confirmText: "Hapus Permanen",
  });
  if (!ok) return;
  busyId.value = p.id;
  try {
    await $fetch(`/api/admin/pendaftar/${p.id}`, { method: "DELETE", credentials: "include" });
    notify.success(`Peserta "${p.nama}" dihapus`);
    await refresh();
  } catch {
    notify.error("Gagal menghapus peserta");
  } finally {
    busyId.value = null;
  }
}

function resetFilters() {
  search.value = "";
  genderFilter.value = "all";
  statusFilter.value = "all";
}

// =================== Export Image ===================
const { downloadElementAsPng } = useExportPng();
const isExporting = ref(false);
const hiddenPrint = ref<HTMLElement | null>(null);
const hiddenPrintData = ref<{
  lombaNama: string;
  lombaEmoji: string;
  sections: Array<{ publicName: string; peserta: PesertaRow[] }>;
  filterLabel: string;
  totalPeserta: number;
  tanggalCetak: string;
} | null>(null);

const tanggalCetakStr = computed(() => formatTanggalCetak());

const filterLabelStr = computed(() => {
  const parts: string[] = [];
  if (search.value.trim()) parts.push(`cari "${search.value.trim()}"`);
  if (statusFilter.value !== "all") parts.push(statusFilter.value === "hadir" ? "hadir" : "belum hadir");
  if (genderFilter.value !== "all") parts.push(genderFilter.value === "L" ? "laki-laki" : "perempuan");
  return parts.length > 0 ? parts.join(" · ") : "Semua peserta";
});

async function exportImage() {
  if (isExporting.value) return;
  if (filteredSections.value.length === 0) {
    notify.warning("Tidak ada peserta untuk di-export");
    return;
  }
  isExporting.value = true;
  try {
    hiddenPrintData.value = {
      lombaNama: data.value?.lomba?.nama || "",
      lombaEmoji: data.value?.lomba?.emoji || "",
      sections: filteredSections.value.map((s) => ({ publicName: s.publicName, peserta: s.peserta })),
      filterLabel: filterLabelStr.value,
      totalPeserta: filteredCount.value,
      tanggalCetak: tanggalCetakStr.value,
    };
    await nextTick();
    if (!hiddenPrint.value) throw new Error("Print area not ready");
    const safeNama = (data.value?.lomba?.nama || "lomba").replace(/[^a-zA-Z0-9-_]+/g, "-");
    await downloadElementAsPng(
      hiddenPrint.value,
      `peserta-${safeNama}-${new Date().toISOString().slice(0, 10)}.png`
    );
    notify.success("Gambar daftar peserta berhasil diunduh");
  } catch (e: any) {
    notify.error(e?.message || "Gagal mengunduh gambar");
  } finally {
    hiddenPrintData.value = null;
    isExporting.value = false;
  }
}
</script>

<template>
  <AdminShell
    :title="data?.lomba?.nama || 'Peserta Lomba'"
    breadcrumb="Daftar Peserta"
    back-to="/admin/peserta"
    back-label="Kembali ke daftar lomba peserta"
    active-nav="/admin/peserta"
  >
    <template #actions>
      <button
        type="button"
        class="btn btn-sm btn-secondary"
        :disabled="isExporting || filteredSections.length === 0"
        title="Download gambar daftar peserta (PNG)"
        aria-label="Download gambar PNG"
        @click="exportImage"
      >
        <i :class="['fas', isExporting ? 'fa-spinner fa-spin' : 'fa-image']" aria-hidden="true" />
        <span class="hidden md:inline">{{ isExporting ? "Render..." : "Image" }}</span>
      </button>
      <DownloadExcelButton
        variant="btn-secondary"
        size="sm"
        hide-label-mobile
        label="Excel"
        :endpoint="`/api/admin/peserta-excel/${lombaId}`"
        title="Download Excel peserta disetujui lomba ini"
      />
      <NuxtLink :to="`/admin/lomba/${lombaId}/juara`" class="btn btn-sm btn-primary no-underline">
        <i class="fas fa-trophy" aria-hidden="true" />
        <span class="hidden sm:inline">Juara</span>
      </NuxtLink>
    </template>

    <StateError
      v-if="error"
      title="Gagal Memuat Peserta"
      message="Data peserta untuk lomba ini tidak dapat dimuat."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <!-- Attendance Progress Card -->
      <div v-if="totalPeserta > 0" class="card p-4 mb-4">
        <div class="flex flex-col sm:flex-row sm:items-center gap-4">
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[11px] font-bold uppercase tracking-wide text-[#4B5563]">Kehadiran Peserta</span>
              <span class="text-xs font-extrabold text-[#15803D] tabular-nums">{{ hadirPct }}%</span>
            </div>
            <div class="flex items-baseline gap-1.5 mb-2">
              <span class="text-2xl font-extrabold text-[#111827] leading-none tabular-nums">{{ totalHadir }}</span>
              <span class="text-xs text-[#4B5563]">/ {{ totalPeserta }} peserta hadir</span>
            </div>
            <div class="h-2 bg-[#F3F4F6] rounded-full overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-500 ease-out bg-gradient-to-r from-[#15803D] to-[#22C55E]"
                :style="{ width: `${hadirPct}%` }"
              />
            </div>
          </div>
          <div class="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto flex-shrink-0">
            <div class="text-center min-w-[78px] px-3 py-2 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
              <div class="text-[10px] font-bold uppercase tracking-wide text-[#15803D]">Hadir</div>
              <div class="text-xl font-extrabold text-[#15803D] leading-tight mt-0.5 tabular-nums">{{ totalHadir }}</div>
            </div>
            <div
              class="text-center min-w-[78px] px-3 py-2 rounded-xl border"
              :class="totalAbsen > 0 ? 'bg-[#FEF2F2] border-[#FECACA]' : 'bg-[#F9FAFB] border-[#E5E7EB]'"
            >
              <div
                class="text-[10px] font-bold uppercase tracking-wide"
                :class="totalAbsen > 0 ? 'text-[#991B1B]' : 'text-[#6B7280]'"
              >
                Belum Hadir
              </div>
              <div
                class="text-xl font-extrabold leading-tight mt-0.5 tabular-nums"
                :class="totalAbsen > 0 ? 'text-[#991B1B]' : 'text-[#6B7280]'"
              >
                {{ totalAbsen }}
              </div>
            </div>
          </div>
        </div>
        <p v-if="totalAbsen > 0" class="text-xs text-[#4B5563] mt-3 pt-3 border-t border-[#F3F4F6] flex items-start gap-2">
          <i class="fas fa-circle-info text-primary mt-0.5 flex-shrink-0" aria-hidden="true" />
          <span>
            <strong class="text-[#111827]">{{ totalAbsen }}</strong> peserta belum hadir. Tekan tombol
            <strong class="text-[#15803D]">✓ Hadir</strong> pada baris peserta saat registrasi ulang di lokasi.
          </span>
        </p>
      </div>

      <!-- Search + Filters -->
      <div v-if="totalPeserta > 0" class="mb-4 space-y-2.5">
        <div class="relative">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] text-sm" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            aria-label="Cari nama atau nomor peserta"
            placeholder="Cari nama atau nomor peserta..."
            class="input !pl-10 !pr-10"
          />
          <button
            v-if="search"
            type="button"
            class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827] flex items-center justify-center"
            aria-label="Bersihkan pencarian"
            @click="search = ''"
          >
            <i class="fas fa-xmark text-xs" aria-hidden="true" />
          </button>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter status kehadiran">
            <span class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider mr-0.5">Status</span>
            <button
              v-for="opt in [
                { key: 'all', label: 'Semua', count: totalPeserta },
                { key: 'hadir', label: 'Hadir', count: totalHadir },
                { key: 'absen', label: 'Belum Hadir', count: totalAbsen },
              ]"
              :key="opt.key"
              type="button"
              :class="['filter-pill', statusFilter === opt.key ? 'filter-pill-active' : '']"
              :aria-pressed="statusFilter === opt.key"
              @click="statusFilter = opt.key as any"
            >
              <span>{{ opt.label }}</span>
              <span class="filter-pill-count">{{ opt.count }}</span>
            </button>
          </div>
          <span class="hidden sm:block w-px h-5 bg-[#E5E7EB]" aria-hidden="true" />
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter jenis kelamin">
            <span class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider mr-0.5">JK</span>
            <button
              v-for="opt in [
                { key: 'all', label: 'Semua' },
                { key: 'L', label: 'Laki-laki' },
                { key: 'P', label: 'Perempuan' },
              ]"
              :key="opt.key"
              type="button"
              :class="['filter-pill', genderFilter === opt.key ? 'filter-pill-active' : '']"
              :aria-pressed="genderFilter === opt.key"
              @click="genderFilter = opt.key as any"
            >
              {{ opt.label }}
            </button>
            <button
              v-if="filterActive"
              type="button"
              class="ml-auto sm:ml-2 text-xs text-primary font-bold hover:underline inline-flex items-center gap-1"
              @click="resetFilters"
            >
              <i class="fas fa-rotate-left text-[10px]" aria-hidden="true" /> Reset
            </button>
          </div>
        </div>

        <div v-if="filterActive" class="text-xs text-[#4B5563]">
          Menampilkan <strong class="text-[#111827]">{{ filteredCount }}</strong> dari {{ totalPeserta }} peserta
        </div>
      </div>

      <!-- Empty: no approved participants -->
      <div v-if="totalPeserta === 0" class="card p-10 text-center">
        <div class="w-16 h-16 rounded-2xl bg-[#FFF5F5] border border-[#FECACA] mx-auto mb-3 flex items-center justify-center text-3xl text-primary" aria-hidden="true">
          <i class="fas fa-user-check" />
        </div>
        <strong class="block text-[#111827] text-base mb-1">Belum ada peserta disetujui</strong>
        <p class="text-xs text-[#4B5563] mb-4 max-w-[320px] mx-auto">
          Peserta baru yang menunggu verifikasi ada di halaman Approval, atau tambah langsung lewat Input Manual.
        </p>
        <div class="flex items-center justify-center gap-2 flex-wrap">
          <NuxtLink :to="`/admin/approval?lomba=${lombaId}`" class="btn btn-primary btn-sm no-underline">
            <i class="fas fa-clipboard-check" aria-hidden="true" /> Buka Approval
          </NuxtLink>
          <NuxtLink to="/admin/input-manual" class="btn btn-secondary btn-sm no-underline">
            <i class="fas fa-user-plus" aria-hidden="true" /> Input Manual
          </NuxtLink>
        </div>
      </div>

      <!-- Empty: filtered -->
      <div v-else-if="filteredSections.length === 0" class="card p-10 text-center text-[#4B5563]">
        <i class="fas fa-search text-4xl text-[#CBD5E1] mb-3 block" aria-hidden="true" />
        <strong class="block text-[#111827] text-base mb-1">Tidak ada hasil cocok</strong>
        <p class="text-xs mb-3">Coba ubah kata kunci pencarian atau filter status.</p>
        <button type="button" class="btn btn-secondary btn-sm" @click="resetFilters">
          <i class="fas fa-rotate-left" aria-hidden="true" /> Reset filter
        </button>
      </div>

      <!-- Peserta Sections -->
      <div v-else class="space-y-5">
        <section v-for="s in filteredSections" :key="s.publicName">
          <div class="flex items-center gap-2 mb-2.5 px-1">
            <h2 class="text-xs font-extrabold text-[#111827] uppercase tracking-wider">{{ s.publicName }}</h2>
            <span class="text-[11px] font-bold bg-[#F3F4F6] text-[#374151] px-2.5 py-0.5 rounded-full tabular-nums">
              {{ s.peserta.length }} orang
            </span>
            <span
              v-if="sectionStats(s.peserta).had > 0"
              class="text-[11px] font-bold bg-[#DCFCE7] text-[#15803D] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 tabular-nums"
            >
              <i class="fas fa-check text-[9px]" aria-hidden="true" />
              <span>{{ sectionStats(s.peserta).had }} hadir</span>
            </span>
          </div>

          <!-- Desktop Table -->
          <div class="hidden md:block card overflow-x-auto">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Nomor</th>
                  <th>Nama</th>
                  <th>JK</th>
                  <th>Umur</th>
                  <th>Kehadiran</th>
                  <th class="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in s.peserta" :key="p.id">
                  <td class="font-mono text-xs text-[#4B5563]" :title="p.nomor">{{ shortNomor(p.nomor) }}</td>
                  <td class="font-bold text-[#111827]">{{ p.nama }}</td>
                  <td>
                    <span
                      :class="['jk-pill', p.jenisKelamin === 'L' ? 'jk-pill-l' : 'jk-pill-p']"
                      :title="p.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'"
                    >
                      <i :class="['fas', p.jenisKelamin === 'L' ? 'fa-mars' : 'fa-venus']" aria-hidden="true" />
                      <span class="font-bold">{{ p.jenisKelamin }}</span>
                    </span>
                  </td>
                  <td class="tabular-nums">{{ p.umur }} th</td>
                  <td>
                    <span :class="['status-badge', p.hadir ? 'status-approved' : 'status-rejected']">
                      <i :class="['fas', p.hadir ? 'fa-check' : 'fa-clock', 'text-[9px]']" aria-hidden="true" />
                      <span>{{ p.hadir ? "Hadir" : "Belum Hadir" }}</span>
                    </span>
                  </td>
                  <td>
                    <div class="row-actions justify-end">
                      <button
                        type="button"
                        :disabled="busyId === p.id"
                        :class="['icon-action', p.hadir ? 'warn' : 'approve']"
                        :title="p.hadir ? 'Batalkan kehadiran' : 'Tandai hadir'"
                        :aria-label="p.hadir ? `Batalkan kehadiran ${p.nama}` : `Tandai ${p.nama} hadir`"
                        @click="toggleHadir(p)"
                      >
                        <i
                          :class="[
                            'fas text-xs',
                            busyId === p.id ? 'fa-spinner fa-spin' : p.hadir ? 'fa-rotate-left' : 'fa-check',
                          ]"
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        :disabled="busyId === p.id"
                        class="icon-action danger"
                        :title="`Hapus ${p.nama}`"
                        :aria-label="`Hapus ${p.nama}`"
                        @click="deleteP(p)"
                      >
                        <i class="fas fa-trash text-xs" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Sleek Mobile Cards (Name-first, compact 2-row ergonomics) -->
          <div class="md:hidden space-y-2">
            <div
              v-for="p in s.peserta"
              :key="p.id"
              class="bg-white border border-[#E6E9EF] rounded-xl p-3.5 shadow-sm flex items-center gap-3"
            >
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-extrabold text-sm text-[#111827] truncate">{{ p.nama }}</span>
                  <span :class="['status-badge flex-shrink-0', p.hadir ? 'status-approved' : 'status-rejected']">
                    {{ p.hadir ? "Hadir" : "Absen" }}
                  </span>
                </div>
                <div class="flex items-center gap-2 mt-1 text-xs text-[#4B5563]">
                  <span class="font-mono text-[11px] bg-[#F3F4F6] px-1.5 py-0.5 rounded font-semibold" :title="p.nomor">
                    {{ shortNomor(p.nomor) }}
                  </span>
                  <span :class="['jk-pill', p.jenisKelamin === 'L' ? 'jk-pill-l' : 'jk-pill-p']">
                    <i :class="['fas', p.jenisKelamin === 'L' ? 'fa-mars' : 'fa-venus']" aria-hidden="true" />
                    <span class="font-bold">{{ p.jenisKelamin }}</span>
                  </span>
                  <span class="tabular-nums">{{ p.umur }} th</span>
                </div>
              </div>
              <div class="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  :disabled="busyId === p.id"
                  :class="['icon-action !w-10 !h-10', p.hadir ? 'warn' : 'approve']"
                  :aria-label="p.hadir ? `Batalkan kehadiran ${p.nama}` : `Tandai ${p.nama} hadir`"
                  @click="toggleHadir(p)"
                >
                  <i
                    :class="[
                      'fas',
                      busyId === p.id ? 'fa-spinner fa-spin' : p.hadir ? 'fa-rotate-left' : 'fa-check',
                    ]"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  :disabled="busyId === p.id"
                  class="icon-action danger !w-10 !h-10"
                  :aria-label="`Hapus ${p.nama}`"
                  @click="deleteP(p)"
                >
                  <i class="fas fa-trash" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>
  </AdminShell>

  <!-- Branded off-screen printable card for PNG export -->
  <div
    v-if="hiddenPrintData"
    aria-hidden="true"
    style="position: fixed; left: -10000px; top: 0; pointer-events: none;"
  >
    <div ref="hiddenPrint" class="peserta-print-card">
      <div class="peserta-print-header">
        <span class="peserta-print-emoji">{{ hiddenPrintData.lombaEmoji }}</span>
        <div>
          <h1 class="peserta-print-title">{{ hiddenPrintData.lombaNama }}</h1>
          <div class="peserta-print-sub">
            {{ hiddenPrintData.totalPeserta }} peserta · {{ hiddenPrintData.filterLabel }} · {{ hiddenPrintData.tanggalCetak }}
          </div>
        </div>
      </div>
      <div class="peserta-print-body">
        <div v-for="(s, idx) in hiddenPrintData.sections" :key="idx" class="peserta-print-section">
          <h2 class="peserta-print-section-title">
            <span>{{ s.publicName }}</span>
            <span class="peserta-print-section-count">{{ s.peserta.length }} orang</span>
          </h2>
          <table class="peserta-print-table">
            <thead>
              <tr>
                <th class="peserta-print-th-no">No</th>
                <th class="peserta-print-th-nama">Nama Peserta</th>
                <th class="peserta-print-th-jk">JK</th>
                <th class="peserta-print-th-umur">Umur</th>
                <th class="peserta-print-th-status">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(p, i) in s.peserta" :key="p.id">
                <td class="peserta-print-td-no">{{ i + 1 }}</td>
                <td class="peserta-print-td-nama">{{ p.nama }}</td>
                <td class="peserta-print-td-jk">{{ p.jenisKelamin }}</td>
                <td class="peserta-print-td-umur">{{ p.umur }} th</td>
                <td :class="['peserta-print-td-status', p.hadir ? 'is-hadir' : 'is-absen']">
                  {{ p.hadir ? "Hadir" : "Absen" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="peserta-print-footer">Daftar Peserta · {{ hiddenPrintData.lombaNama }}</p>
      </div>
    </div>
  </div>
</template>

<style>
.peserta-print-card {
  background: #FFFFFF;
  border: 1px solid #E5E7EB;
  border-radius: 12px;
  overflow: hidden;
  width: 720px;
  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
  color: #1F2937;
}
.peserta-print-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 24px;
  background: linear-gradient(135deg, #D91B1B 0%, #9D1010 100%);
  color: #FFFFFF;
}
.peserta-print-emoji { font-size: 36px; line-height: 1; flex-shrink: 0; }
.peserta-print-title { font-size: 21px; font-weight: 800; margin: 0; color: #FFFFFF; }
.peserta-print-sub { font-size: 12px; color: rgba(255, 255, 255, 0.9); margin-top: 3px; }
.peserta-print-body { padding: 20px 24px; font-size: 13px; }
.peserta-print-section { margin-bottom: 20px; }
.peserta-print-section-title {
  font-size: 13px; font-weight: 800; text-transform: uppercase;
  color: #9D1010; margin: 0 0 8px;
  display: flex; align-items: center; gap: 8px;
}
.peserta-print-section-count {
  font-size: 11px; font-weight: 700; color: #374151;
  background: #F3F4F6; padding: 2px 8px; border-radius: 999px; text-transform: none;
}
.peserta-print-table {
  width: 100%; border-collapse: collapse; font-size: 12px; table-layout: fixed;
}
.peserta-print-table thead { background: #FEF2F2; }
.peserta-print-th-no, .peserta-print-th-nama, .peserta-print-th-jk, .peserta-print-th-umur, .peserta-print-th-status {
  padding: 8px 8px; text-align: left; font-weight: 700; color: #9D1010;
  font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em;
  border-bottom: 1.5px solid #FECACA;
}
.peserta-print-th-no { width: 42px; }
.peserta-print-th-jk { width: 46px; }
.peserta-print-th-umur { width: 68px; }
.peserta-print-th-status { width: 78px; }
.peserta-print-td-no, .peserta-print-td-nama, .peserta-print-td-jk, .peserta-print-td-umur, .peserta-print-td-status {
  padding: 8px 8px; border-bottom: 1px solid #F3F4F6; font-variant-numeric: tabular-nums;
}
.peserta-print-td-no { color: #6B7280; }
.peserta-print-td-nama { font-weight: 700; color: #111827; word-break: break-word; }
.peserta-print-td-jk { font-weight: 700; color: #374151; }
.peserta-print-td-umur { color: #374151; }
.peserta-print-td-status { font-weight: 700; }
.peserta-print-td-status.is-hadir { color: #15803D; }
.peserta-print-td-status.is-absen { color: #B91C1C; }
.peserta-print-footer {
  margin: 18px 0 0; padding-top: 12px; border-top: 1px solid #E5E7EB;
  font-size: 11px; color: #6B7280; text-align: center;
}
</style>
