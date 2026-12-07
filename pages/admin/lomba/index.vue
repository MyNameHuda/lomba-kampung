<script setup lang="ts">
// Admin Lomba CRUD — safe explicit status transitions (no accidental 1-click flip),
// responsive filter & sort toolbar, aligned cards, distinct icon action colors, and error retry.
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
  selesai: "status-hadir",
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
        <i class="fas fa-plus" aria-hidden="true" />
        <span class="hidden sm:inline">Tambah Lomba</span>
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
      <p class="text-xs sm:text-sm text-[#4B5563] mb-4">
        Tambah, ubah jadwal/PJ, atur juara, atau selesaikan perlombaan.
      </p>

      <!-- Search + Sort row (Sort stays visible on mobile, never buried in horizontal scroll) -->
      <div class="flex flex-col sm:flex-row gap-2.5 mb-3">
        <div class="flex-1 relative">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] text-sm" aria-hidden="true" />
          <input
            v-model="search"
            type="search"
            aria-label="Cari nama atau deskripsi lomba"
            placeholder="Cari nama atau deskripsi lomba..."
            class="input !pl-10 !pr-10"
          />
          <button
            v-if="search"
            type="button"
            aria-label="Bersihkan pencarian"
            class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] flex items-center justify-center"
            @click="search = ''"
          >
            <i class="fas fa-xmark text-xs" aria-hidden="true" />
          </button>
        </div>
        <div class="flex items-center gap-2">
          <label for="lomba-sort" class="text-xs font-bold text-[#4B5563] whitespace-nowrap">Urutkan:</label>
          <select
            id="lomba-sort"
            v-model="sortBy"
            class="input !w-auto !py-2.5 text-xs font-bold"
          >
            <option value="urutan">Urutan Tampil</option>
            <option value="nama">Nama (A–Z)</option>
            <option value="peserta">Peserta Terbanyak</option>
          </select>
        </div>
      </div>

      <!-- Status Filter Pills -->
      <div class="flex items-center gap-1.5 flex-wrap mb-4" role="group" aria-label="Filter status lomba">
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
        <button
          v-if="hasFilter"
          type="button"
          class="text-xs font-bold text-primary hover:underline px-2 py-1 ml-1"
          @click="resetFilters"
        >
          Reset filter
        </button>
      </div>

      <div v-if="visibleItems.length === 0" class="card p-10 text-center text-[#4B5563]">
        <i :class="['fas', items.length === 0 ? 'fa-trophy' : 'fa-search', 'text-4xl text-[#CBD5E1] mb-3 block']" aria-hidden="true" />
        <strong class="block text-[#111827] text-base mb-1">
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
          class="bg-white border border-[#E6E9EF] rounded-2xl p-4 shadow-sm hover:border-primary/60 hover:shadow-md transition-all flex flex-col gap-3"
        >
          <!-- Header -->
          <div class="flex items-start gap-3">
            <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-[#FFF1F1] to-[#FCD9D9] border border-[#F9C6C6] flex items-center justify-center text-2xl flex-shrink-0" aria-hidden="true">
              {{ l.emoji }}
            </div>
            <div class="flex-1 min-w-0">
              <h2 class="font-extrabold text-[15px] text-[#111827] leading-snug mb-1.5 break-words">{{ l.nama }}</h2>
              <div class="flex flex-wrap items-center gap-1.5">
                <!-- Read-only status pill (explicit actions live in footer) -->
                <span class="status-badge" :class="STATUS_BADGE[l.status]">
                  <i class="fas fa-circle text-[6px]" aria-hidden="true" />
                  <span>{{ STATUS_LABEL[l.status] || l.status }}</span>
                </span>
                <span
                  v-if="l.pendaftaranDibuka === false"
                  class="status-badge status-rejected"
                  title="Pendaftaran online ditutup"
                >
                  <i class="fas fa-lock text-[9px]" aria-hidden="true" /> Tutup
                </span>
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                  :class="l.faseEnabled ? 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]' : 'bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]'"
                >
                  <i :class="['fas', l.faseEnabled ? 'fa-sitemap' : 'fa-stream', 'text-[9px]']" aria-hidden="true" />
                  <span>{{ l.faseEnabled ? "3 Fase" : "2 Fase" }}</span>
                </span>
              </div>
            </div>
          </div>

          <p v-if="l.deskripsi" class="text-xs text-[#4B5563] leading-relaxed line-clamp-2">{{ l.deskripsi }}</p>

          <!-- Categories + Jadwal -->
          <div v-if="(l.kategoriEligible || []).length > 0" class="flex flex-col gap-1.5">
            <div
              v-for="g in groupKategoriByPublicName(
                (l.kategoriEligible || []).filter((kid: string) => katMap.has(kid)),
                katMap
              )"
              :key="g.publicName"
              class="flex items-center gap-2 flex-wrap"
            >
              <KatTag
                size="sm"
                :nama="g.publicName"
                :color-bg="katMap.get(g.kategoriIds[0])?.colorBg"
                :color-text="katMap.get(g.kategoriIds[0])?.colorText"
                :color-border="katMap.get(g.kategoriIds[0])?.colorBorder"
              />
              <template v-for="j in uniqueJadwalsForGroup(l, g.kategoriIds)" :key="`${g.publicName}-${j.tanggal}`">
                <span class="text-[11px] text-[#4B5563] flex items-center gap-1">
                  <i class="far fa-calendar text-primary text-[10px]" aria-hidden="true" />
                  <span class="font-semibold text-[#374151]">{{ formatTanggalLomba(j.tanggal, "short") }}</span>
                  <span v-if="j.jam" class="text-[#6B7280]">· {{ j.jam }}</span>
                </span>
              </template>
            </div>
          </div>

          <!-- Stats + Actions pushed to card bottom for horizontal alignment -->
          <div class="mt-auto pt-2.5 border-t border-[#F3F4F6] space-y-3">
            <div class="flex items-center gap-4 text-xs text-[#374151]">
              <div class="flex items-center gap-1.5">
                <i class="fas fa-users text-[#6B7280]" aria-hidden="true" />
                <span class="tabular-nums"><strong class="text-[#111827]">{{ counts[l.id] || 0 }}</strong> pendaftar</span>
              </div>
              <div class="flex items-center gap-1.5">
                <i class="fas fa-trophy text-[#6B7280]" aria-hidden="true" />
                <span class="tabular-nums"><strong class="text-[#111827]">{{ juaraSummary[l.id]?.totalJuara || 0 }}</strong> juara</span>
              </div>
            </div>

            <div class="row-actions flex-wrap items-center">
              <NuxtLink
                :to="`/admin/peserta/${l.id}`"
                class="icon-action info"
                title="Lihat peserta"
                :aria-label="`Lihat peserta ${l.nama}`"
              >
                <i class="fas fa-users text-xs" aria-hidden="true" />
              </NuxtLink>
              <NuxtLink
                :to="`/admin/lomba/${l.id}/juara`"
                class="icon-action success"
                title="Kelola fase & juara"
                :aria-label="`Kelola juara ${l.nama}`"
              >
                <i class="fas fa-trophy text-xs" aria-hidden="true" />
              </NuxtLink>
              <button
                v-if="l.status === 'draft'"
                type="button"
                class="icon-action success"
                title="Aktifkan & tampilkan ke publik"
                :aria-label="`Aktifkan lomba ${l.nama}`"
                :disabled="busy === l.id"
                @click="aktifkanDraft(l)"
              >
                <i class="fas text-xs" :class="busy === l.id ? 'fa-spinner fa-spin' : 'fa-play'" aria-hidden="true" />
              </button>
              <button
                v-else-if="l.status === 'aktif'"
                type="button"
                class="icon-action"
                :class="juaraSummary[l.id]?.allReady ? 'success' : 'warn'"
                :title="juaraSummary[l.id]?.allReady ? 'Selesaikan perlombaan (juara siap)' : 'Selesaikan perlombaan (juara belum lengkap)'"
                :aria-label="`Selesaikan perlombaan ${l.nama}`"
                :disabled="busy === l.id"
                @click="selesaikanLomba(l)"
              >
                <i class="fas text-xs" :class="busy === l.id ? 'fa-spinner fa-spin' : 'fa-flag-checkered'" aria-hidden="true" />
              </button>
              <button
                v-else-if="l.status === 'selesai'"
                type="button"
                class="icon-action info"
                title="Buka kembali lomba (juara bisa diedit ulang)"
                :aria-label="`Buka kembali lomba ${l.nama}`"
                :disabled="busy === l.id"
                @click="bukaKembaliLomba(l)"
              >
                <i class="fas text-xs" :class="busy === l.id ? 'fa-spinner fa-spin' : 'fa-lock-open'" aria-hidden="true" />
              </button>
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
                class="icon-action danger ml-auto"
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
