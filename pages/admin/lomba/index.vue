<script setup lang="ts">
// Admin Lomba CRUD — Concept B Zamrud Nusantara Edition.
// Preserves all CRUD actions, explicit safe status transitions (draft->aktif,
// aktif->selesai, selesai->aktif), search/filter/sort, and LombaModal.
import AdminShell from "~/components/AdminShell.vue";
import KatTag from "~/components/KatTag.vue";
import { useNotify } from "~/composables/useNotify";
import { formatTanggalLomba, groupKategoriByPublicName } from "~/utils/format";

useHead({ title: "Manajemen Lomba — Admin" });

const { data, pending, error, refresh } = await useFetch<any>("/api/admin/lomba?withCounts=1", {
  credentials: "include",
});

const items = ref<any[]>(data.value?.lomba ?? []);
watch(data, (v) => {
  if (v?.lomba) items.value = v.lomba;
});

const counts = computed<Record<number, number>>(() => data.value?.counts ?? {});
const juaraSummary = computed<Record<number, { totalJuara: number; allReady: boolean }>>(
  () => data.value?.juaraSummary ?? {}
);
const kats = computed<any[]>(() => data.value?.kats ?? []);
const katMap = computed(() => new Map<string, any>(kats.value.map((k: any) => [k.id, k])));

const statusCounts = computed<Record<string, number>>(() => {
  const c: Record<string, number> = { all: items.value.length, aktif: 0, selesai: 0, draft: 0 };
  for (const l of items.value) {
    if (l.status in c) c[l.status]++;
  }
  return c;
});

const search = ref("");
const statusFilter = ref<"all" | "aktif" | "selesai" | "draft">("all");
const sortBy = ref<"urutan" | "nama" | "peserta">("urutan");
const hasFilter = computed(() => search.value.trim() !== "" || statusFilter.value !== "all");

function resetFilters() {
  search.value = "";
  statusFilter.value = "all";
  sortBy.value = "urutan";
}

const visibleItems = computed(() => {
  const q = search.value.trim().toLowerCase();
  const result = items.value.filter((l: any) => {
    if (q && !l.nama.toLowerCase().includes(q) && !(l.deskripsi || "").toLowerCase().includes(q)) return false;
    if (statusFilter.value !== "all" && l.status !== statusFilter.value) return false;
    return true;
  });
  return [...result].sort((a: any, b: any) => {
    if (sortBy.value === "nama") return a.nama.localeCompare(b.nama);
    if (sortBy.value === "peserta") return (counts.value[b.id] || 0) - (counts.value[a.id] || 0);
    return a.urutan - b.urutan;
  });
});

const STATUS_LABEL: Record<string, string> = { all: "Semua", aktif: "Aktif", selesai: "Selesai", draft: "Draft" };
const STATUS_BADGE: Record<string, string> = {
  aktif: "status-approved",
  selesai: "status-dark",
  draft: "status-pending",
};

const notify = useNotify();
const busy = ref<number | null>(null);
const savingModal = ref(false);

const editing = ref<any | null>(null);
const creating = ref(false);

function openCreate() {
  editing.value = null;
  creating.value = true;
}
function openEdit(l: any) {
  editing.value = l;
  creating.value = false;
}
function closeModal() {
  if (savingModal.value) return;
  creating.value = false;
  editing.value = null;
}

async function saveLomba(formData: any) {
  if (savingModal.value) return;
  savingModal.value = true;
  try {
    if (editing.value?.id) {
      await $fetch(`/api/admin/lomba/${editing.value.id}`, {
        method: "PATCH",
        body: formData,
        credentials: "include",
      });
      notify.success("Lomba berhasil diperbarui");
    } else {
      await $fetch("/api/admin/lomba", { method: "POST", body: formData, credentials: "include" });
      notify.success("Lomba berhasil ditambahkan");
    }
    savingModal.value = false;
    closeModal();
    await refresh();
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menyimpan lomba");
  } finally {
    savingModal.value = false;
  }
}

async function deleteLomba(l: any) {
  const ok = await notify.confirm({
    title: "Hapus Lomba",
    message: `Hapus "${l.nama}"?\n\nSemua peserta dan data juara terkait akan ikut terhapus permanen.`,
    confirmText: "Hapus Permanen",
    variant: "danger",
  });
  if (!ok) return;
  busy.value = l.id;
  try {
    await $fetch(`/api/admin/lomba/${l.id}`, { method: "DELETE", credentials: "include" });
    notify.success(`Lomba "${l.nama}" dihapus`);
    await refresh();
  } catch {
    notify.error("Gagal menghapus lomba");
  } finally {
    busy.value = null;
  }
}

async function aktifkanDraft(l: any) {
  const ok = await notify.confirm({
    title: "Publikasikan Lomba",
    message: `Ubah status "${l.nama}" dari Draft menjadi Aktif?\n\nLomba akan langsung tampil di halaman publik.`,
    confirmText: "Aktifkan",
    variant: "default",
  });
  if (!ok) return;
  busy.value = l.id;
  try {
    await $fetch(`/api/admin/lomba/${l.id}`, { method: "PATCH", body: { status: "aktif" }, credentials: "include" });
    items.value = items.value.map((x: any) => (x.id === l.id ? { ...x, status: "aktif" } : x));
    notify.success(`"${l.nama}" sekarang Aktif di halaman publik`);
  } catch {
    notify.error("Gagal mengaktifkan lomba");
  } finally {
    busy.value = null;
  }
}

async function selesaikanLomba(l: any) {
  const ready = juaraSummary.value[l.id]?.allReady;
  const ok = await notify.confirm({
    title: "Selesaikan Perlombaan",
    message: ready
      ? `Yakin selesaikan "${l.nama}"?\n\nJuara 1, 2, dan 3 akan dikunci dan diumumkan ke publik. Jika perlu revisi, lomba tetap dapat dibuka kembali nanti.`
      : `Juara 1/2 belum lengkap di beberapa kategori untuk "${l.nama}". Tetap coba selesaikan?`,
    confirmText: "Selesaikan",
    variant: ready ? "default" : "danger",
  });
  if (!ok) return;
  busy.value = l.id;
  try {
    await $fetch(`/api/admin/lomba/${l.id}/selesai`, { method: "POST", credentials: "include" });
    notify.success(`Perlombaan "${l.nama}" diselesaikan`);
    await refresh();
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menyelesaikan perlombaan");
  } finally {
    busy.value = null;
  }
}

async function bukaKembaliLomba(l: any) {
  const ok = await notify.confirm({
    title: "Buka Kembali Lomba",
    message: `Buka kembali "${l.nama}"?\n\nStatus kembali ke "Aktif" agar juara atau fase dapat diedit ulang.`,
    confirmText: "Buka Kembali",
    variant: "default",
  });
  if (!ok) return;
  busy.value = l.id;
  try {
    await $fetch(`/api/admin/lomba/${l.id}`, { method: "PATCH", body: { status: "aktif" }, credentials: "include" });
    items.value = items.value.map((x: any) => (x.id === l.id ? { ...x, status: "aktif" } : x));
    notify.success(`"${l.nama}" dibuka kembali — juara bisa diedit ulang`);
  } catch {
    notify.error("Gagal membuka kembali lomba");
  } finally {
    busy.value = null;
  }
}

function uniqueJadwalsForGroup(l: any, kategoriIds: string[]) {
  const seen = new Set<number>();
  const out: { kategoriId: string; tanggal: number; jam: string | null }[] = [];
  for (const kid of kategoriIds) {
    const j = l.jadwalByKategori?.[kid];
    if (!j || j.tanggal == null) continue;
    if (seen.has(j.tanggal)) continue;
    seen.add(j.tanggal);
    out.push(j);
  }
  return out.sort((a, b) => a.tanggal - b.tanggal);
}
</script>

<template>
  <AdminShell title="Manajemen Lomba" active-nav="/admin/lomba">
    <template #actions>
      <button type="button" class="btn btn-primary btn-sm" @click="openCreate">
        <i class="fas fa-plus text-[11px]" aria-hidden="true" />
        <span>Tambah Lomba</span>
      </button>
    </template>

    <StateError
      v-if="error"
      title="Gagal Memuat Daftar Lomba"
      message="Tidak dapat memuat data perlombaan. Silakan coba lagi."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <!-- Search + Filter + Sort Toolbar -->
      <div class="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
        <div class="search-festive flex-1">
          <i class="fas fa-search search-icon" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            aria-label="Cari nama atau deskripsi lomba"
            placeholder="Cari nama atau deskripsi lomba..."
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

        <div class="flex items-center gap-2 flex-wrap">
          <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter status lomba">
            <button
              v-for="s in (['all', 'aktif', 'selesai', 'draft'] as const)"
              :key="s"
              type="button"
              :aria-pressed="statusFilter === s"
              :class="['filter-pill', statusFilter === s ? 'filter-pill-active' : '']"
              @click="statusFilter = s"
            >
              <span>{{ STATUS_LABEL[s] }}</span>
              <span class="filter-pill-count">{{ statusCounts[s] ?? 0 }}</span>
            </button>
          </div>

          <select
            id="lomba-sort"
            v-model="sortBy"
            aria-label="Urutkan lomba"
            class="input !w-auto !py-2 !rounded-full text-xs font-semibold"
          >
            <option value="urutan">Urutan Tampil</option>
            <option value="nama">Nama (A–Z)</option>
            <option value="peserta">Peserta Terbanyak</option>
          </select>

          <button
            v-if="hasFilter"
            type="button"
            class="text-xs font-semibold text-[#C8321A] hover:underline px-2 py-1"
            @click="resetFilters"
          >
            Reset
          </button>
        </div>
      </div>

      <div v-if="visibleItems.length === 0" class="card p-10 text-center text-[#475B53]">
        <i :class="['fas', items.length === 0 ? 'fa-trophy' : 'fa-search', 'text-4xl text-[#D6E2DC] mb-3 block']" aria-hidden="true" />
        <strong class="block text-[#11221C] text-base mb-1">
          {{ items.length === 0 ? "Belum ada lomba" : "Tidak ada lomba yang cocok" }}
        </strong>
        <p class="text-xs mb-4">
          {{ items.length === 0 ? 'Klik "Tambah Lomba" untuk membuat perlombaan pertama.' : "Coba kata kunci lain atau ubah filter status." }}
        </p>
        <button v-if="items.length === 0" type="button" class="btn btn-primary btn-sm" @click="openCreate">
          <i class="fas fa-plus" aria-hidden="true" /> Tambah Lomba
        </button>
        <button v-else type="button" class="btn btn-secondary btn-sm" @click="resetFilters">
          <i class="fas fa-rotate-left" aria-hidden="true" /> Reset Filter
        </button>
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <article
          v-for="l in visibleItems"
          :key="l.id"
          class="bg-white border border-[#D6E2DC] rounded-[20px] p-5 shadow-sm hover:border-[#0B4F3A] hover:shadow-md transition-all flex flex-col gap-3.5"
        >
          <!-- Header -->
          <div class="flex items-start gap-3">
            <div class="w-12 h-12 rounded-2xl bg-[#EBF2EE] border border-[#D6E2DC] flex items-center justify-center text-2xl flex-shrink-0" aria-hidden="true">
              {{ l.emoji }}
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <h2 class="font-semibold text-[16px] text-[#11221C] leading-snug break-words">{{ l.nama }}</h2>
                <span class="status-badge flex-shrink-0" :class="STATUS_BADGE[l.status]">
                  <i class="fas fa-circle text-[5px]" aria-hidden="true" />
                  <span>{{ STATUS_LABEL[l.status] || l.status }}</span>
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-[#5A6E66]">
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5F8F6] border border-[#D6E2DC] font-medium">
                  {{ l.faseEnabled ? "3 Fase" : "2 Fase" }}
                </span>
                <span class="tabular-nums font-medium">
                  {{ counts[l.id] || 0 }} peserta · {{ juaraSummary[l.id]?.totalJuara || 0 }} juara
                </span>
                <span
                  v-if="l.pendaftaranDibuka === false"
                  class="status-badge status-rejected !py-0.5"
                  title="Pendaftaran online ditutup"
                >
                  <i class="fas fa-lock text-[9px]" aria-hidden="true" /> Tutup
                </span>
              </div>
            </div>
          </div>

          <p v-if="l.deskripsi" class="text-xs text-[#475B53] leading-relaxed line-clamp-2 m-0">{{ l.deskripsi }}</p>

          <!-- Categories + Jadwal -->
          <div v-if="(l.kategoriEligible || []).length > 0" class="flex flex-wrap gap-1.5">
            <div
              v-for="g in groupKategoriByPublicName(
                (l.kategoriEligible || []).filter((kid: string) => katMap.has(kid)),
                katMap
              )"
              :key="g.publicName"
              class="inline-flex items-center gap-1.5 bg-[#F5F8F6] border border-[#D6E2DC] rounded-full pr-2.5 py-0.5 pl-0.5"
            >
              <KatTag
                size="sm"
                :nama="g.publicName"
                :color-bg="katMap.get(g.kategoriIds[0])?.colorBg"
                :color-text="katMap.get(g.kategoriIds[0])?.colorText"
                :color-border="katMap.get(g.kategoriIds[0])?.colorBorder"
              />
              <template v-for="j in uniqueJadwalsForGroup(l, g.kategoriIds)" :key="`${g.publicName}-${j.tanggal}`">
                <span class="text-[11px] text-[#475B53]">
                  {{ formatTanggalLomba(j.tanggal, "short") }}<span v-if="j.jam"> · {{ j.jam }}</span>
                </span>
              </template>
            </div>
          </div>

          <!-- Action Pills Footer -->
          <div class="mt-auto pt-3 border-t border-[#EBF2EE] flex items-center gap-1.5 flex-wrap">
            <NuxtLink
              :to="`/admin/peserta/${l.id}`"
              class="btn btn-secondary btn-sm no-underline !px-3"
              :aria-label="`Lihat peserta ${l.nama}`"
            >
              <span>Peserta ({{ counts[l.id] || 0 }})</span>
            </NuxtLink>
            <NuxtLink
              :to="`/admin/lomba/${l.id}/juara`"
              class="btn btn-emerald btn-sm no-underline !px-3"
              :aria-label="`Kelola juara ${l.nama}`"
            >
              <span>Kelola Juara</span>
            </NuxtLink>

            <button
              v-if="l.status === 'draft'"
              type="button"
              class="btn btn-emerald-soft btn-sm !px-3"
              :disabled="busy === l.id"
              @click="aktifkanDraft(l)"
            >
              <span>Aktifkan</span>
            </button>
            <button
              v-else-if="l.status === 'aktif'"
              type="button"
              class="btn btn-sm !px-3"
              :class="juaraSummary[l.id]?.allReady ? 'btn-emerald-soft' : 'btn-soft'"
              :disabled="busy === l.id"
              @click="selesaikanLomba(l)"
            >
              <span>Selesaikan</span>
            </button>
            <button
              v-else-if="l.status === 'selesai'"
              type="button"
              class="btn btn-secondary btn-sm !px-3"
              :disabled="busy === l.id"
              @click="bukaKembaliLomba(l)"
            >
              <span>Buka Kembali</span>
            </button>

            <div class="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                class="icon-action"
                title="Edit lomba"
                :aria-label="`Edit lomba ${l.nama}`"
                :disabled="busy === l.id"
                @click="openEdit(l)"
              >
                <i class="fas fa-pen text-xs" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="icon-action danger"
                title="Hapus lomba"
                :aria-label="`Hapus lomba ${l.nama}`"
                :disabled="busy === l.id"
                @click="deleteLomba(l)"
              >
                <i class="fas text-xs" :class="busy === l.id ? 'fa-spinner fa-spin' : 'fa-trash'" aria-hidden="true" />
              </button>
            </div>
          </div>
        </article>
      </div>
    </template>

    <LombaModal
      v-if="creating || editing"
      :editing="editing"
      :kats="kats"
      :next-urutan="(items.length || 0) + 1"
      :saving="savingModal"
      @close="closeModal"
      @save="saveLomba"
    />
  </AdminShell>
</template>
