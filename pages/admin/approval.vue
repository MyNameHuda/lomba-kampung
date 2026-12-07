<script setup lang="ts">
// Admin approval queue — non-colliding sticky bulk bar, mobile-friendly card
// layout, semantic confirmable Reject (amber) vs Delete (red), ?lomba= deep-link.
import AdminShell from "~/components/AdminShell.vue";
import { useNotify } from "~/composables/useNotify";
import { getInitials, timeAgo, shortNomor } from "~/utils/format";
import type { LombaSlim, KategoriSlim } from "~/utils/types";

useHead({ title: "Approval Pendaftar — Admin" });

interface PendaftarRow {
  id: number; nomor: string; nama: string;
  status: "pending" | "disetujui" | "ditolak";
  lombaId: number; lombaNama: string; lombaEmoji: string;
  kategoriNama: string; kategoriColor: string;
  jenisKelamin: "L" | "P"; umur: number;
  createdAt: number;
}

const route = useRoute();
const { data, pending, error, refresh } = await useFetch<{
  items: PendaftarRow[];
  kats: KategoriSlim[];
  lomba: LombaSlim[];
}>("/api/admin/approval-list", { credentials: "include" });

const items = ref<PendaftarRow[]>(data.value?.items ?? []);
watch(
  () => data.value?.items,
  (curr) => {
    if (curr) items.value = curr;
  }
);
const lombaMap = computed(() => new Map((data.value?.lomba ?? []).map((l) => [l.id, l])));

const initialLomba = Number(route.query.lomba);
const search = ref("");
const filterLomba = ref<number | "all">(
  Number.isInteger(initialLomba) && initialLomba > 0 ? initialLomba : "all"
);
const selected = ref<Set<number>>(new Set());

const visibleItems = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value.filter((p) => {
    if (filterLomba.value !== "all" && p.lombaId !== filterLomba.value) return false;
    if (q && !p.nama.toLowerCase().includes(q) && !p.nomor.toLowerCase().includes(q)) return false;
    return true;
  });
});

watch(visibleItems, (curr) => {
  if (selected.value.size === 0) return;
  const visibleIds = new Set(curr.map((p) => p.id));
  let changed = false;
  const next = new Set<number>();
  for (const id of selected.value) {
    if (visibleIds.has(id)) next.add(id);
    else changed = true;
  }
  if (changed) selected.value = next;
});

const allSelected = computed(
  () => visibleItems.value.length > 0 && visibleItems.value.every((p) => selected.value.has(p.id))
);
const someSelected = computed(
  () => visibleItems.value.some((p) => selected.value.has(p.id)) && !allSelected.value
);

// Only show lomba pills that actually have pending registrants (or are currently filtered)
const lombaFilterOpts = computed(() => {
  const countsByLomba = new Map<number, number>();
  for (const p of items.value) {
    countsByLomba.set(p.lombaId, (countsByLomba.get(p.lombaId) ?? 0) + 1);
  }
  const opts: Array<{ key: number | "all"; label: string; count: number; emoji?: string }> = [
    { key: "all", label: "Semua", count: items.value.length },
  ];
  for (const l of lombaMap.value.values()) {
    const count = countsByLomba.get(l.id) ?? 0;
    if (count > 0 || filterLomba.value === l.id) {
      opts.push({ key: l.id, label: l.nama, count, emoji: l.emoji });
    }
  }
  return opts;
});

const uniqueLombaCount = computed(() => new Set(items.value.map((p) => p.lombaId)).size);
const filterActive = computed(() => search.value.trim() !== "" || filterLomba.value !== "all");

const groupedByLomba = computed(() => {
  const map = new Map<number, PendaftarRow[]>();
  for (const p of visibleItems.value) {
    if (!map.has(p.lombaId)) map.set(p.lombaId, []);
    map.get(p.lombaId)!.push(p);
  }
  return Array.from(map.entries()).map(([lombaId, rows]) => ({ lombaId, rows }));
});

function toggleAll() {
  if (allSelected.value) {
    for (const p of visibleItems.value) selected.value.delete(p.id);
  } else {
    for (const p of visibleItems.value) selected.value.add(p.id);
  }
  selected.value = new Set(selected.value);
}
function toggleOne(id: number) {
  if (selected.value.has(id)) selected.value.delete(id);
  else selected.value.add(id);
  selected.value = new Set(selected.value);
}
function clearSelection() {
  selected.value = new Set();
}
function resetFilters() {
  search.value = "";
  filterLomba.value = "all";
}

const notify = useNotify();
const busy = ref(false);

async function bulkAction(action: "approve" | "reject" | "delete", explicitIds?: number[]) {
  if (busy.value) return;
  const ids = explicitIds ?? Array.from(selected.value);
  if (ids.length === 0) {
    notify.warning("Pilih minimal 1 pendaftar");
    return;
  }
  if (action === "reject") {
    const ok = await notify.confirm({
      title: "Tolak Pendaftar",
      message: `Yakin menolak ${ids.length} pendaftar? Status mereka akan diubah menjadi Ditolak.`,
      confirmText: "Ya, Tolak",
      variant: "default",
    });
    if (!ok) return;
  } else if (action === "delete") {
    const ok = await notify.confirm({
      title: "Hapus Pendaftar Permanen",
      message: `Yakin menghapus ${ids.length} pendaftar secara permanen? Data yang dihapus tidak dapat dikembalikan.`,
      confirmText: "Hapus Permanen",
      variant: "danger",
    });
    if (!ok) return;
  }
  busy.value = true;
  try {
    await $fetch("/api/admin/pendaftar/bulk", {
      method: "POST",
      body: { action, ids },
      credentials: "include",
    });
    const verb = action === "approve" ? "disetujui" : action === "reject" ? "ditolak" : "dihapus";
    notify.success(`${ids.length} pendaftar berhasil ${verb}`);
    if (explicitIds) {
      const next = new Set(selected.value);
      for (const id of explicitIds) next.delete(id);
      selected.value = next;
    } else {
      selected.value = new Set();
    }
    await refresh();
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } };
    notify.error(err.data?.statusMessage || "Gagal memproses aksi");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AdminShell title="Approval Pendaftar" active-nav="/admin/approval">
    <StateError
      v-if="error"
      title="Gagal Memuat Antrean Approval"
      message="Data pendaftar menunggu verifikasi tidak dapat dimuat."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <p class="text-xs sm:text-sm text-[#4B5563] mb-4">
        Verifikasi pendaftar baru dari halaman publik. Peserta yang disetujui akan otomatis tampil di daftar lomba.
      </p>

      <!-- Stats summary -->
      <div v-if="items.length > 0" class="card p-4 mb-4">
        <div class="flex items-center gap-5 flex-wrap">
          <div>
            <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide">Menunggu</div>
            <div class="text-2xl font-extrabold text-[#B45309] leading-none mt-1 tabular-nums">{{ items.length }}</div>
          </div>
          <div class="w-px h-10 bg-[#E5E7EB]" />
          <div>
            <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide">Lomba</div>
            <div class="text-2xl font-extrabold text-[#111827] leading-none mt-1 tabular-nums">{{ uniqueLombaCount }}</div>
          </div>
        </div>
      </div>

      <!-- Search + active lomba filters -->
      <div v-if="items.length > 0 || filterActive" class="mb-4 space-y-2.5">
        <div class="relative">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] text-sm" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            aria-label="Cari nama atau nomor pendaftar"
            placeholder="Cari nama atau nomor pendaftar..."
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

        <div v-if="lombaFilterOpts.length > 1" class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter berdasarkan lomba">
          <span class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider mr-0.5">Lomba</span>
          <button
            v-for="opt in lombaFilterOpts"
            :key="opt.key"
            type="button"
            :class="['filter-pill', filterLomba === opt.key ? 'filter-pill-active' : '']"
            :aria-pressed="filterLomba === opt.key"
            @click="filterLomba = opt.key"
          >
            <span v-if="opt.emoji" aria-hidden="true">{{ opt.emoji }}</span>
            <span>{{ opt.label }}</span>
            <span class="filter-pill-count">{{ opt.count }}</span>
          </button>
          <button
            v-if="filterActive"
            type="button"
            class="ml-auto text-xs text-primary font-bold hover:underline inline-flex items-center gap-1"
            @click="resetFilters"
          >
            <i class="fas fa-rotate-left text-[10px]" aria-hidden="true" /> Reset
          </button>
        </div>
      </div>

      <!-- Sticky Bulk Action Bar (offset cleanly below z-30 admin-topbar!) -->
      <div
        v-if="selected.size > 0"
        class="bg-[#FFFBEB] border border-[#FCD34D] rounded-xl p-3 mb-4 flex items-center gap-2 flex-wrap sticky top-[62px] z-20 shadow-md"
      >
        <strong class="text-xs text-[#92400E] inline-flex items-center gap-1.5 mr-1">
          <i class="fas fa-check-square" aria-hidden="true" />
          <span>{{ selected.size }} dipilih</span>
        </strong>
        <button type="button" class="btn btn-sm btn-success" :disabled="busy" @click="bulkAction('approve')">
          <i class="fas" :class="busy ? 'fa-spinner fa-spin' : 'fa-check'" aria-hidden="true" />
          <span>Setujui</span>
        </button>
        <button
          type="button"
          class="btn btn-sm bg-[#B45309] hover:bg-[#92400E] text-white"
          :disabled="busy"
          @click="bulkAction('reject')"
        >
          <i class="fas fa-ban" aria-hidden="true" />
          <span>Tolak</span>
        </button>
        <button type="button" class="btn btn-sm btn-danger" :disabled="busy" @click="bulkAction('delete')">
          <i class="fas fa-trash" aria-hidden="true" />
          <span>Hapus</span>
        </button>
        <button
          type="button"
          class="btn btn-sm btn-ghost ml-auto text-xs"
          :disabled="busy"
          @click="clearSelection"
        >
          Batal pilih
        </button>
      </div>

      <!-- Empty: all clear -->
      <div v-if="items.length === 0" class="card p-10 text-center text-[#4B5563]">
        <div class="w-16 h-16 rounded-2xl bg-[#DCFCE7] mx-auto mb-3 flex items-center justify-center text-3xl text-[#15803D]" aria-hidden="true">
          <i class="fas fa-check-circle" />
        </div>
        <strong class="block text-[#111827] text-base mb-1">Antrean approval bersih!</strong>
        <p class="text-xs">Semua pendaftar sudah diverifikasi. Belum ada pendaftar pending saat ini.</p>
      </div>

      <!-- Empty: filtered out -->
      <div v-else-if="visibleItems.length === 0" class="card p-10 text-center text-[#4B5563]">
        <i class="fas fa-search text-4xl text-[#CBD5E1] mb-3 block" aria-hidden="true" />
        <strong class="block text-[#111827] text-base mb-1">Tidak ada hasil cocok</strong>
        <p class="text-xs mb-3">Coba kata kunci atau filter lomba lainnya.</p>
        <button type="button" class="btn btn-secondary btn-sm" @click="resetFilters">
          <i class="fas fa-rotate-left" aria-hidden="true" /> Reset filter
        </button>
      </div>

      <!-- Grouped Pending List -->
      <div v-else class="space-y-4">
        <label class="bg-white border border-[#E6E9EF] rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer select-none shadow-sm">
          <input
            type="checkbox"
            class="w-4 h-4 accent-primary cursor-pointer"
            :checked="allSelected"
            :indeterminate="someSelected"
            @change="toggleAll"
          />
          <span class="text-xs font-bold text-[#111827]">Pilih semua yang tampil ({{ visibleItems.length }})</span>
        </label>

        <div v-for="group in groupedByLomba" :key="group.lombaId" class="space-y-2">
          <div class="lomba-section-header">
            <span class="ls-emoji" aria-hidden="true">{{ lombaMap.get(group.lombaId)?.emoji }}</span>
            <span class="ls-nama">{{ lombaMap.get(group.lombaId)?.nama }}</span>
            <span class="ls-count">{{ group.rows.length }}</span>
          </div>

          <div
            v-for="p in group.rows"
            :key="p.id"
            class="pendaftar-card"
            :style="{ '--accent': p.kategoriColor }"
          >
            <div class="pc-top items-center">
              <input
                type="checkbox"
                class="w-4 h-4 accent-primary cursor-pointer flex-shrink-0"
                :checked="selected.has(p.id)"
                :aria-label="`Pilih ${p.nama}`"
                @change="toggleOne(p.id)"
              />
              <div class="pc-avatar hidden sm:flex" aria-hidden="true">{{ getInitials(p.nama) }}</div>
              <div class="pc-identity">
                <div class="pc-nama">{{ p.nama }}</div>
                <div class="text-xs text-[#4B5563] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span class="font-mono text-[11px] bg-[#F3F4F6] px-1.5 py-0.5 rounded font-semibold" :title="p.nomor">
                    {{ shortNomor(p.nomor) }}
                  </span>
                  <span>{{ p.umur }} th</span>
                  <span class="text-[#CBD5E1]">·</span>
                  <span>{{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}</span>
                </div>
              </div>
              <!-- Desktop inline actions -->
              <div class="hidden sm:flex pc-actions">
                <button
                  type="button"
                  class="icon-action success"
                  title="Setujui"
                  :aria-label="`Setujui ${p.nama}`"
                  :disabled="busy"
                  @click="bulkAction('approve', [p.id])"
                >
                  <i class="fas fa-check" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="icon-action warn"
                  title="Tolak"
                  :aria-label="`Tolak ${p.nama}`"
                  :disabled="busy"
                  @click="bulkAction('reject', [p.id])"
                >
                  <i class="fas fa-ban" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="icon-action danger"
                  title="Hapus permanen"
                  :aria-label="`Hapus ${p.nama}`"
                  :disabled="busy"
                  @click="bulkAction('delete', [p.id])"
                >
                  <i class="fas fa-trash" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="pc-divider" />
            <div class="pc-meta">
              <span class="pc-meta-item font-semibold text-[#374151]">
                <i class="fas fa-tag text-[11px] text-primary" aria-hidden="true" />
                <span>{{ p.kategoriNama }}</span>
              </span>
              <span class="pc-time !text-[#6B7280]">
                <i class="far fa-clock" aria-hidden="true" />
                <span>{{ timeAgo(new Date(p.createdAt * 1000).toISOString()) }}</span>
              </span>
            </div>

            <!-- Mobile full-width labeled action row (prevents 72px name squish on 360px!) -->
            <div class="grid grid-cols-3 gap-1.5 pt-1 sm:hidden">
              <button
                type="button"
                class="btn btn-sm btn-success !px-2"
                :disabled="busy"
                @click="bulkAction('approve', [p.id])"
              >
                <i class="fas fa-check" aria-hidden="true" /> Setujui
              </button>
              <button
                type="button"
                class="btn btn-sm bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] !px-2"
                :disabled="busy"
                @click="bulkAction('reject', [p.id])"
              >
                <i class="fas fa-ban" aria-hidden="true" /> Tolak
              </button>
              <button
                type="button"
                class="btn btn-sm bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] !px-2"
                :disabled="busy"
                @click="bulkAction('delete', [p.id])"
              >
                <i class="fas fa-trash" aria-hidden="true" /> Hapus
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </AdminShell>
</template>
