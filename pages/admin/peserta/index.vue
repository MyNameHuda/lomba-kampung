<script setup lang="ts">
// Admin peserta overview — Concept B Zamrud Nusantara Edition.
// Summary banner with emerald/marigold KPI chips, search/filter/sort capsules,
// 3-column clickable lomba directory cards with deep-linked pending pills.
import AdminShell from "~/components/AdminShell.vue";
import DownloadExcelButton from "~/components/DownloadExcelButton.vue";

useHead({ title: "Peserta — Admin" });

type Lomba = {
  id: number;
  nama: string;
  emoji: string;
  status: string;
  count: number;
  pending: number;
  total: number;
};

const { data, pending, error, refresh } = await useFetch<{ items: Lomba[] }>(
  "/api/admin/peserta-list",
  { credentials: "include" }
);
const items = computed(() => data.value?.items ?? []);

const search = ref("");
const statusFilter = ref<"all" | "aktif" | "selesai" | "draft">("all");
const sortKey = ref<"count" | "nama" | "status">("count");

const statusOpts = computed(() => [
  { key: "all" as const, label: "Semua", count: items.value.length },
  { key: "aktif" as const, label: "Aktif", count: items.value.filter((l) => l.status === "aktif").length },
  { key: "selesai" as const, label: "Selesai", count: items.value.filter((l) => l.status === "selesai").length },
  { key: "draft" as const, label: "Draft", count: items.value.filter((l) => l.status === "draft").length },
]);

const sortOpts: Array<{ key: "count" | "nama" | "status"; label: string }> = [
  { key: "count", label: "Terbanyak" },
  { key: "nama", label: "A–Z" },
  { key: "status", label: "Status" },
];

const STATUS_TEXT: Record<string, string> = {
  aktif: "Aktif",
  selesai: "Selesai",
  draft: "Draft",
};

const visibleItems = computed(() => {
  const q = search.value.trim().toLowerCase();
  let result = items.value;
  if (q) result = result.filter((l) => l.nama.toLowerCase().includes(q));
  if (statusFilter.value !== "all") {
    result = result.filter((l) => l.status === statusFilter.value);
  }
  const sorted = [...result];
  if (sortKey.value === "count") {
    sorted.sort((a, b) => b.count - a.count || a.nama.localeCompare(b.nama));
  } else if (sortKey.value === "nama") {
    sorted.sort((a, b) => a.nama.localeCompare(b.nama));
  } else if (sortKey.value === "status") {
    sorted.sort((a, b) => a.status.localeCompare(b.status) || b.count - a.count);
  }
  return sorted;
});

const totalPeserta = computed(() => items.value.reduce((s, l) => s + l.count, 0));
const totalPending = computed(() => items.value.reduce((s, l) => s + l.pending, 0));
const kosongCount = computed(() => items.value.filter((l) => l.count === 0 && l.pending === 0).length);
const filterActive = computed(() => search.value.trim() !== "" || statusFilter.value !== "all");

function resetFilters() {
  search.value = "";
  statusFilter.value = "all";
}

function statusClass(status: string): string {
  if (status === "aktif") return "status-approved";
  if (status === "selesai") return "status-dark";
  return "status-pending";
}
</script>

<template>
  <AdminShell title="Daftar Peserta per Cabang Lomba" active-nav="/admin/peserta">
    <template #actions>
      <DownloadExcelButton variant="btn-secondary" size="sm" label="Export Semua Excel" />
    </template>

    <StateError
      v-if="error"
      title="Gagal Memuat Daftar Peserta"
      message="Tidak dapat mengambil ringkasan peserta per lomba."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <!-- Overview Summary Banner -->
      <div v-if="items.length > 0" class="card p-5 mb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-base font-semibold text-[#11221C]">Direktori Absensi &amp; Peserta</h2>
          <p class="text-xs text-[#475B53] mt-0.5 m-0">
            Pilih cabang lomba untuk mencatat kehadiran di lapangan, cetak PNG, atau export Excel.
            <span v-if="kosongCount > 0"> ({{ kosongCount }} lomba belum ada pendaftar)</span>
          </p>
        </div>

        <div class="grid grid-cols-2 sm:flex items-center gap-3 flex-shrink-0">
          <div class="rounded-2xl bg-[#E3F2EC] border border-[#B4DCCB] px-4 py-3 min-w-[140px]">
            <div class="text-2xl font-semibold tracking-tight text-[#0B4F3A] tabular-nums leading-none">
              {{ totalPeserta }}
            </div>
            <div class="text-xs text-[#475B53] mt-1">Disetujui · {{ items.length }} cabang</div>
          </div>
          <NuxtLink
            to="/admin/approval"
            class="rounded-2xl bg-[#FEF6E4] border border-[#F4D58D] px-4 py-3 min-w-[140px] no-underline hover:border-[#9A5804] transition-colors"
          >
            <div class="text-2xl font-semibold tracking-tight text-[#9A5804] tabular-nums leading-none">
              {{ totalPending }}
            </div>
            <div class="text-xs text-[#475B53] mt-1">Menunggu approval</div>
          </NuxtLink>
        </div>
      </div>

      <!-- Search + Filter + Sort -->
      <div class="mb-5 space-y-3">
        <div class="search-festive">
          <i class="fas fa-search search-icon" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            aria-label="Cari nama lomba"
            placeholder="Cari nama cabang lomba..."
          />
          <button
            v-if="search"
            type="button"
            class="search-clear"
            aria-label="Bersihkan pencarian"
            @click="search = ''"
          >
            <i class="fas fa-xmark text-xs" aria-hidden="true" />
          </button>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter status lomba">
            <button
              v-for="opt in statusOpts"
              :key="opt.key"
              type="button"
              :class="['filter-pill', statusFilter === opt.key ? 'filter-pill-active' : '']"
              :aria-pressed="statusFilter === opt.key"
              @click="statusFilter = opt.key"
            >
              <span>{{ opt.label }}</span>
              <span class="filter-pill-count">{{ opt.count }}</span>
            </button>
          </div>
          <span class="hidden sm:block w-px h-5 bg-[#D6E2DC]" aria-hidden="true" />
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Urutkan lomba">
            <span class="text-[11px] font-semibold text-[#5A6E66] uppercase tracking-wider mr-0.5">Urut</span>
            <button
              v-for="opt in sortOpts"
              :key="opt.key"
              type="button"
              :class="['filter-pill', sortKey === opt.key ? 'filter-pill-active' : '']"
              :aria-pressed="sortKey === opt.key"
              @click="sortKey = opt.key"
            >
              {{ opt.label }}
            </button>
            <button
              v-if="filterActive"
              type="button"
              class="ml-auto sm:ml-2 text-xs text-[#C8321A] font-semibold hover:underline inline-flex items-center gap-1"
              @click="resetFilters"
            >
              <i class="fas fa-rotate-left text-[10px]" aria-hidden="true" /> Reset
            </button>
          </div>
        </div>
      </div>

      <div v-if="items.length === 0" class="card p-10 text-center text-[#475B53]">
        <i class="fas fa-trophy text-4xl text-[#D6E2DC] mb-3 block" aria-hidden="true" />
        <strong class="block text-[#11221C] text-base mb-1">Belum ada lomba</strong>
        <p class="text-xs">
          Buka <NuxtLink to="/admin/lomba" class="text-[#0B4F3A] underline font-semibold">Manajemen Lomba</NuxtLink> untuk mulai membuat lomba.
        </p>
      </div>

      <div v-else-if="visibleItems.length === 0" class="card p-10 text-center text-[#475B53]">
        <i class="fas fa-search text-4xl text-[#D6E2DC] mb-3 block" aria-hidden="true" />
        <strong class="block text-[#11221C] text-base mb-1">Tidak ada lomba yang cocok</strong>
        <p class="text-xs mb-3">Coba kata kunci atau filter status lainnya.</p>
        <button type="button" class="btn btn-secondary btn-sm" @click="resetFilters">
          <i class="fas fa-rotate-left" aria-hidden="true" /> Reset Filter
        </button>
      </div>

      <!-- 3-Column Clickable Lomba Cards -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <article
          v-for="l in visibleItems"
          :key="l.id"
          class="relative group bg-white border border-[#D6E2DC] rounded-[20px] p-5 shadow-sm hover:border-[#0B4F3A] hover:shadow-md transition-all flex flex-col gap-3.5"
        >
          <div class="flex items-center gap-3.5">
            <div
              class="w-12 h-12 rounded-2xl bg-[#EBF2EE] border border-[#D6E2DC] flex items-center justify-center text-2xl flex-shrink-0"
              aria-hidden="true"
            >
              {{ l.emoji }}
            </div>
            <div class="flex-1 min-w-0">
              <h3 class="font-semibold text-[16px] text-[#11221C] leading-tight break-words group-hover:text-[#0B4F3A] transition-colors">
                <NuxtLink
                  :to="`/admin/peserta/${l.id}`"
                  class="no-underline text-inherit after:content-[''] after:absolute after:inset-0"
                >
                  {{ l.nama }}
                </NuxtLink>
              </h3>
              <div class="text-xs text-[#0B4F3A] font-medium mt-1 tabular-nums">
                {{ STATUS_TEXT[l.status] || l.status }} · {{ l.count }} peserta disetujui
              </div>
            </div>
          </div>

          <div class="pt-3 border-t border-[#EBF2EE] flex items-center justify-between gap-2 text-xs flex-wrap">
            <NuxtLink
              v-if="l.pending > 0"
              :to="`/admin/approval?lomba=${l.id}`"
              class="relative z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF6E4] text-[#9A5804] border border-[#F4D58D] text-[11px] font-semibold hover:bg-[#FDE6B8] transition-colors no-underline"
              :title="`Review ${l.pending} pendaftar menunggu approval`"
            >
              <i class="fas fa-circle text-[5px]" aria-hidden="true" />
              <span>{{ l.pending }} menunggu</span>
            </NuxtLink>
            <span v-else :class="['status-badge', statusClass(l.status)]">
              <i class="fas fa-circle text-[5px]" aria-hidden="true" />
              <span>{{ l.status === 'selesai' ? 'Selesai' : l.count > 0 ? 'Semua disetujui' : 'Belum ada peserta' }}</span>
            </span>

            <span class="text-xs font-semibold text-[#0B4F3A] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
              <span>{{ l.status === 'selesai' ? 'Lihat Data' : 'Buka Absensi' }}</span>
              <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
            </span>
          </div>
        </article>
      </div>
    </template>
  </AdminShell>
</template>
