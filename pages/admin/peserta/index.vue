<script setup lang="ts">
// Admin peserta list — full-card stretched click area with chevron affordance,
// deep-linked pending pills (/admin/approval?lomba=id), WCAG AA labels, error retry.
import AdminShell from "~/components/AdminShell.vue";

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
  if (status === "selesai") return "status-hadir";
  return "status-pending";
}
</script>

<template>
  <AdminShell title="Daftar Peserta" active-nav="/admin/peserta">
    <StateError
      v-if="error"
      title="Gagal Memuat Daftar Peserta"
      message="Tidak dapat mengambil ringkasan peserta per lomba."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <p class="text-xs sm:text-sm text-[#4B5563] mb-4">
        Pilih lomba untuk melihat daftar peserta, mencatat kehadiran, export data, atau kelola juara.
      </p>

      <!-- Stats summary -->
      <div v-if="items.length > 0" class="card p-4 mb-4">
        <div class="flex items-center gap-5 flex-wrap">
          <div>
            <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide">Lomba</div>
            <div class="text-2xl font-extrabold text-[#111827] leading-none mt-1 tabular-nums">{{ items.length }}</div>
          </div>
          <div class="w-px h-10 bg-[#E5E7EB]" />
          <div>
            <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide">Peserta</div>
            <div class="text-2xl font-extrabold text-[#15803D] leading-none mt-1 tabular-nums">{{ totalPeserta }}</div>
          </div>
          <template v-if="totalPending > 0">
            <div class="w-px h-10 bg-[#E5E7EB]" />
            <div>
              <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide">Pending</div>
              <div class="text-2xl font-extrabold text-[#B45309] leading-none mt-1 tabular-nums">{{ totalPending }}</div>
            </div>
          </template>
          <div v-if="kosongCount > 0" class="sm:ml-auto text-xs text-[#4B5563]">
            <i class="fas fa-circle-info text-[#6B7280]" aria-hidden="true" />
            {{ kosongCount }} lomba belum ada pendaftar
          </div>
        </div>
      </div>

      <!-- Search + Filter + Sort -->
      <div class="mb-4 space-y-2.5">
        <div class="relative">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] text-sm" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            aria-label="Cari nama lomba"
            placeholder="Cari nama lomba..."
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
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter status lomba">
            <span class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider mr-0.5">Status</span>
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
          <span class="hidden sm:block w-px h-5 bg-[#E5E7EB]" aria-hidden="true" />
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Urutkan lomba">
            <span class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider mr-0.5">Urut</span>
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
              class="ml-auto sm:ml-2 text-xs text-primary font-bold hover:underline inline-flex items-center gap-1"
              @click="resetFilters"
            >
              <i class="fas fa-rotate-left text-[10px]" aria-hidden="true" /> Reset
            </button>
          </div>
        </div>
      </div>

      <div v-if="items.length === 0" class="card p-10 text-center text-[#4B5563]">
        <i class="fas fa-trophy text-4xl text-[#CBD5E1] mb-3 block" aria-hidden="true" />
        <strong class="block text-[#111827] text-base mb-1">Belum ada lomba</strong>
        <p class="text-xs">
          Buka <NuxtLink to="/admin/lomba" class="text-primary underline font-bold">Manajemen Lomba</NuxtLink> untuk mulai membuat lomba.
        </p>
      </div>

      <div v-else-if="visibleItems.length === 0" class="card p-10 text-center text-[#4B5563]">
        <i class="fas fa-search text-4xl text-[#CBD5E1] mb-3 block" aria-hidden="true" />
        <strong class="block text-[#111827] text-base mb-1">Tidak ada lomba yang cocok</strong>
        <p class="text-xs mb-3">Coba kata kunci atau filter status lainnya.</p>
        <button type="button" class="btn btn-secondary btn-sm" @click="resetFilters">
          <i class="fas fa-rotate-left" aria-hidden="true" /> Reset filter
        </button>
      </div>

      <!-- Full-card clickable grid using stretched-link pattern -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <article
          v-for="l in visibleItems"
          :key="l.id"
          class="relative group bg-white border border-[#E6E9EF] rounded-2xl p-4 shadow-sm hover:border-primary hover:shadow-md transition-all flex flex-col gap-3"
        >
          <div class="flex items-center gap-3">
            <div
              class="w-12 h-12 rounded-xl bg-gradient-to-br from-[#FFF1F1] to-[#FCD9D9] border border-[#F9C6C6] flex items-center justify-center text-2xl flex-shrink-0"
              aria-hidden="true"
            >
              {{ l.emoji }}
            </div>
            <div class="flex-1 min-w-0">
              <h2 class="font-extrabold text-[15px] text-[#111827] leading-tight break-words group-hover:text-primary transition-colors">
                <NuxtLink
                  :to="`/admin/peserta/${l.id}`"
                  class="no-underline text-inherit after:content-[''] after:absolute after:inset-0"
                >
                  {{ l.nama }}
                </NuxtLink>
              </h2>
              <span :class="['status-badge mt-1.5', statusClass(l.status)]">
                <i class="fas fa-circle text-[6px]" aria-hidden="true" />
                <span>{{ STATUS_TEXT[l.status] || l.status }}</span>
              </span>
            </div>
            <i class="fas fa-chevron-right text-xs text-[#CBD5E1] group-hover:text-primary group-hover:translate-x-0.5 transition-all flex-shrink-0" aria-hidden="true" />
          </div>

          <div class="pt-2.5 border-t border-[#F3F4F6] flex items-center gap-2 text-xs text-[#374151] flex-wrap">
            <span v-if="l.count > 0" class="inline-flex items-center gap-1.5 tabular-nums">
              <i class="fas fa-users text-[#6B7280]" aria-hidden="true" />
              <span><strong class="text-[#111827]">{{ l.count }}</strong> peserta disetujui</span>
            </span>

            <NuxtLink
              v-if="l.pending > 0"
              :to="`/admin/approval?lomba=${l.id}`"
              class="relative z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-bold hover:bg-[#FDE68A] transition-colors no-underline"
              :title="`Review ${l.pending} pendaftar menunggu approval`"
            >
              <i class="fas fa-clock text-[9px]" aria-hidden="true" />
              <span>{{ l.pending }} menunggu</span>
            </NuxtLink>

            <span v-if="l.count === 0 && l.pending === 0" class="inline-flex items-center gap-1.5 text-[#6B7280]">
              <i class="fas fa-user-plus text-[11px]" aria-hidden="true" />
              <span>Belum ada pendaftar</span>
            </span>
          </div>
        </article>
      </div>
    </template>
  </AdminShell>
</template>
