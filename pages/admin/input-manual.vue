<script setup lang="ts">
// Admin Input Manual — rapid on-site registration with mobile auto-collapse picker,
// specific validation, autofocus on submit, accessible copy modals (z-50), and branded PNG export.
import AdminShell from "~/components/AdminShell.vue";
import { useNotify } from "~/composables/useNotify";
import { useExportPng } from "~/composables/useExportPng";
import { formatAgeRange, formatTanggalCetak, getInitials } from "~/utils/format";
import { SUMBER as SUMBER_CONST } from "~/utils/constants";

useHead({ title: "Input Manual — Admin" });

const VIRTUAL_ANAK_ID = "_anak_virtual";

const { data, pending, error, refresh } = await useFetch<any>("/api/admin/input-manual-data", {
  credentials: "include",
});

const lombaList = computed(() => data.value?.lombaList ?? []);
const kats = computed(() => data.value?.kats ?? []);
const pesertaByLomba = ref<Record<number, any[]>>({});
watch(
  () => data.value?.pesertaByLomba,
  (val) => {
    const next: Record<number, any[]> = {};
    if (val) {
      for (const [k, list] of Object.entries(val)) {
        next[Number(k)] = Array.isArray(list) ? list.slice() : [];
      }
    }
    pesertaByLomba.value = next;
  },
  { immediate: true }
);
const sourceByLomba = computed<Record<number, any[]>>(() => data.value?.sourceByLomba ?? {});

const lombaId = ref<number | null>(null);
const selectedKatGroup = ref<string>("");
const expandedGroup = ref<string>("");
const nama = ref("");
const namaInputRef = ref<HTMLInputElement | null>(null);
const jenisKelamin = ref<"L" | "P">("L");
const kategoriId = ref<string>("");
const showAllList = ref(false);
const umur = ref<number | string | null>(null);
const submitting = ref(false);
const deletingId = ref<number | null>(null);
const pesertaList = computed<any[]>(() =>
  lombaId.value != null ? (pesertaByLomba.value[lombaId.value] ?? []) : []
);
const sortMode = ref<"nama" | "umur">("nama");

const notify = useNotify();

type KatGroupKey = string;

interface KatGroup {
  key: KatGroupKey;
  label: string;
  ageRange: string;
  barColor: string;
  avatarBg: string;
  headerBg: string;
  icon: string;
  katIds: string[];
}

const GROUP_PALETTE = [
  { barColor: "bg-blue-500", avatarBg: "bg-blue-100 text-blue-700", headerBg: "bg-blue-50" },
  { barColor: "bg-green-500", avatarBg: "bg-green-100 text-green-700", headerBg: "bg-green-50" },
  { barColor: "bg-orange-500", avatarBg: "bg-orange-100 text-orange-700", headerBg: "bg-orange-50" },
  { barColor: "bg-pink-500", avatarBg: "bg-pink-100 text-pink-700", headerBg: "bg-pink-50" },
  { barColor: "bg-purple-500", avatarBg: "bg-purple-100 text-purple-700", headerBg: "bg-purple-50" },
  { barColor: "bg-cyan-500", avatarBg: "bg-cyan-100 text-cyan-700", headerBg: "bg-cyan-50" },
  { barColor: "bg-amber-500", avatarBg: "bg-amber-100 text-amber-700", headerBg: "bg-amber-50" },
  { barColor: "bg-emerald-500", avatarBg: "bg-emerald-100 text-emerald-700", headerBg: "bg-emerald-50" },
];

const katGroups = computed<KatGroup[]>(() => {
  const sorted = [...kats.value].sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
  const groups: KatGroup[] = [];
  const sampleAnak = sorted.find((k) => k.id === "k_anak_l");
  if (sampleAnak) {
    groups.push({
      key: "__virtual_anak",
      label: "Anak",
      ageRange: formatAgeRange(sampleAnak.min, sampleAnak.max),
      ...GROUP_PALETTE[groups.length % GROUP_PALETTE.length],
      icon: sampleAnak.icon || "fa-child",
      katIds: ["k_anak_l", "k_anak_p"],
    });
  }
  for (const k of sorted) {
    if (k.id === "k_anak_l" || k.id === "k_anak_p") continue;
    groups.push({
      key: k.id,
      label: k.nama,
      ageRange: formatAgeRange(k.min, k.max),
      ...GROUP_PALETTE[groups.length % GROUP_PALETTE.length],
      icon: k.icon || "fa-tag",
      katIds: [k.id],
    });
  }
  return groups;
});

const lombaByKatGroup = computed<Record<KatGroupKey, any[]>>(() => {
  const groups: Record<string, any[]> = {};
  for (const g of katGroups.value) groups[g.key] = [];
  for (const l of lombaList.value) {
    const eligible: string[] = l.kategoriEligible || [];
    for (const g of katGroups.value) {
      if (g.katIds.some((kid) => eligible.includes(kid))) {
        groups[g.key].push(l);
      }
    }
  }
  for (const key of Object.keys(groups)) {
    groups[key].sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
  }
  return groups;
});

const availableGroups = computed(() =>
  katGroups.value.filter((g) => lombaByKatGroup.value[g.key]?.length > 0)
);

const filteredLombaList = computed(() => {
  if (!selectedKatGroup.value) return [];
  return lombaByKatGroup.value[selectedKatGroup.value] || [];
});

watch(selectedKatGroup, (newGroup) => {
  if (!newGroup) {
    lombaId.value = null;
    return;
  }
  const stillValid = filteredLombaList.value.some((l: any) => l.id === lombaId.value);
  if (!stillValid) lombaId.value = null;
});

watch(
  filteredLombaList,
  (list) => {
    if (selectedKatGroup.value && list.length > 0 && lombaId.value === null) {
      const firstAktif = list.find((l: any) => l.status === "aktif");
      lombaId.value = firstAktif ? firstAktif.id : list[0].id;
    }
  },
  { immediate: true }
);

const selectedLomba = computed(() => lombaList.value.find((l: any) => l.id === lombaId.value) || null);

const eligibleKats = computed(() => {
  if (!selectedLomba.value) return [];
  const set = new Set(selectedLomba.value.kategoriEligible);
  const base = kats.value.filter((k: any) => set.has(k.id));
  const hasL = base.some((k: any) => k.id === "k_anak_l");
  const hasP = base.some((k: any) => k.id === "k_anak_p");
  if (hasL && hasP) {
    const sample = base.find((k: any) => k.id === "k_anak_l");
    return [
      ...base.filter((k: any) => k.id !== "k_anak_l" && k.id !== "k_anak_p"),
      { ...sample, id: VIRTUAL_ANAK_ID, nama: "Anak" },
    ];
  }
  return base;
});

const selectedKat = computed(() => eligibleKats.value.find((k: any) => k.id === kategoriId.value) || null);
const skipUmur = computed(() => selectedKat.value?.autoAge ?? false);
const useFieldInput = computed(() => !skipUmur.value && selectedKat.value?.inputMode === "field");
const isUmurValidNumber = computed(() => typeof umur.value === "number" && Number.isFinite(umur.value));
const umurError = computed(() => {
  if (skipUmur.value || !selectedKat.value || !isUmurValidNumber.value) return "";
  const val = umur.value as number;
  if (useFieldInput.value) {
    if (val < selectedKat.value.min) return `Minimal ${selectedKat.value.min} tahun`;
    if (selectedKat.value.max < 999 && val > selectedKat.value.max) return `Maksimal ${selectedKat.value.max} tahun`;
  }
  return "";
});
const ageFieldRef = ref<HTMLInputElement | null>(null);

watch(
  () => lombaId.value,
  () => {
    showAllList.value = false;
    const first = eligibleKats.value[0];
    if (first) {
      kategoriId.value = first.id;
      umur.value = first.autoAge ? first.min : null;
      if (first.id === "k_dewasa_p") jenisKelamin.value = "P";
    } else {
      kategoriId.value = "";
      umur.value = null;
    }
  },
  { immediate: true }
);

function onKeydown(e: KeyboardEvent) {
  if (e.key !== "Escape") return;
  if (copySource.value && !copying.value) copySource.value = null;
  else if (showCopyPicker.value) showCopyPicker.value = false;
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  const firstGroup = availableGroups.value[0];
  if (firstGroup) {
    selectedKatGroup.value = firstGroup.key;
    expandedGroup.value = typeof window !== "undefined" && window.innerWidth >= 1024 ? firstGroup.key : "";
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
});

function toggleGroup(key: string) {
  if ((lombaByKatGroup.value[key] || []).length === 0) return;
  if (expandedGroup.value === key) {
    expandedGroup.value = "";
    return;
  }
  expandedGroup.value = key;
  selectedKatGroup.value = key;
}

function pickLomba(l: any, grpKey: string) {
  selectedKatGroup.value = grpKey;
  lombaId.value = l.id;
  // Auto-collapse accordion on mobile/tablet so form inputs are right at hand
  if (typeof window !== "undefined" && window.innerWidth < 1024) {
    expandedGroup.value = "";
  } else {
    expandedGroup.value = grpKey;
  }
}

function selectKategori(id: string) {
  kategoriId.value = id;
  showAllList.value = false;
  const k = eligibleKats.value.find((x: any) => x.id === id);
  if (k) {
    umur.value = k.autoAge ? k.min : null;
    if (k.id === "k_dewasa_p") jenisKelamin.value = "P";
  } else {
    umur.value = null;
  }
}

// =================== Export Image ===================
const { downloadElementAsPng } = useExportPng();
const isExporting = ref(false);
const hiddenPrint = ref<HTMLElement | null>(null);
const hiddenPrintData = ref<{
  lombaNama: string;
  lombaEmoji: string;
  peserta: any[];
  filterLabel: string;
  totalPeserta: number;
  tanggalCetak: string;
} | null>(null);

const tanggalCetakStr = computed(() => formatTanggalCetak());

async function exportImage() {
  if (isExporting.value) return;
  if (sortedPeserta.value.length === 0) {
    notify.warning("Tidak ada peserta untuk di-export");
    return;
  }
  isExporting.value = true;
  try {
    const currentLomba = lombaList.value.find((l: any) => l.id === lombaId.value);
    hiddenPrintData.value = {
      lombaNama: currentLomba?.nama || "",
      lombaEmoji: currentLomba?.emoji || "",
      peserta: sortedPeserta.value,
      filterLabel: filterLabel.value || "Semua peserta",
      totalPeserta: sortedPeserta.value.length,
      tanggalCetak: tanggalCetakStr.value,
    };
    await nextTick();
    if (!hiddenPrint.value) throw new Error("Print area not ready");
    const safeNama = (currentLomba?.nama || "lomba").replace(/[^a-zA-Z0-9-_]+/g, "-");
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

const eligibleAges = computed(() => {
  if (!selectedKat.value || skipUmur.value) return [];
  const arr: number[] = [];
  for (let i = selectedKat.value.min; i <= selectedKat.value.max; i++) arr.push(i);
  return arr;
});

const filteredPesertaList = computed(() => {
  if (showAllList.value || !kategoriId.value) return pesertaList.value;
  if (kategoriId.value === VIRTUAL_ANAK_ID) {
    const targetKatId = jenisKelamin.value === "L" ? "k_anak_l" : "k_anak_p";
    return pesertaList.value.filter((p: any) => p.kategoriId === targetKatId);
  }
  return pesertaList.value.filter((p: any) => p.kategoriId === kategoriId.value);
});

const filterLabel = computed(() => {
  if (showAllList.value || !kategoriId.value) return null;
  const k = eligibleKats.value.find((x: any) => x.id === kategoriId.value);
  const baseName = k?.nama ?? "—";
  if (kategoriId.value === VIRTUAL_ANAK_ID) {
    return `${baseName} (${jenisKelamin.value === "L" ? "Laki-laki" : "Perempuan"})`;
  }
  return baseName;
});

const sortedPeserta = computed(() => {
  const list = [...filteredPesertaList.value];
  if (sortMode.value === "umur") {
    list.sort((a, b) => a.umur - b.umur || a.nama.localeCompare(b.nama));
  } else {
    list.sort((a, b) => a.nama.localeCompare(b.nama));
  }
  return list;
});

async function submit(e: Event) {
  e.preventDefault();
  if (submitting.value) return;
  if (!lombaId.value) {
    notify.warning("Pilih lomba terlebih dahulu");
    return;
  }
  if (!kategoriId.value) {
    notify.warning("Pilih sub-kategori terlebih dahulu");
    return;
  }
  if (!skipUmur.value && !isUmurValidNumber.value) {
    notify.warning("Pilih atau isi umur peserta terlebih dahulu");
    ageFieldRef.value?.focus();
    return;
  }
  if (umurError.value) {
    notify.warning(umurError.value);
    ageFieldRef.value?.focus();
    return;
  }
  if (nama.value.trim().length < 2) {
    notify.warning("Nama lengkap minimal 2 karakter");
    namaInputRef.value?.focus();
    return;
  }

  submitting.value = true;
  const targetLombaId = lombaId.value;
  const finalUmur = skipUmur.value ? (selectedKat.value?.min ?? 0) : (umur.value as number);
  try {
    const realKategoriId =
      kategoriId.value === VIRTUAL_ANAK_ID
        ? jenisKelamin.value === "L"
          ? "k_anak_l"
          : "k_anak_p"
        : kategoriId.value;
    const res = await $fetch<{ id: number; nomor: string }>("/api/admin/pendaftar", {
      method: "POST",
      body: {
        nama: nama.value.trim(),
        jenisKelamin: jenisKelamin.value,
        kategoriId: realKategoriId,
        umur: finalUmur,
        lombaId: targetLombaId,
        hadir: true,
      },
      credentials: "include",
    });
    notify.success(`Peserta ditambahkan! Nomor: ${res.nomor}`);
    const newP = {
      id: res.id,
      nomor: res.nomor,
      nama: nama.value.trim(),
      umur: finalUmur,
      jenisKelamin: jenisKelamin.value,
      kategoriId: realKategoriId,
      kategori: kats.value.find((k: any) => k.id === realKategoriId)?.nama ?? realKategoriId,
      hadir: true,
      sumber: "manual",
      createdAt: Math.floor(Date.now() / 1000),
    };
    const existing = pesertaByLomba.value[targetLombaId] ?? [];
    pesertaByLomba.value = {
      ...pesertaByLomba.value,
      [targetLombaId]: [...existing, newP],
    };
    nama.value = "";
    if (!skipUmur.value) umur.value = null;
    nextTick(() => namaInputRef.value?.focus());
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } };
    notify.error(err.data?.statusMessage || "Gagal menambahkan peserta");
  } finally {
    submitting.value = false;
  }
}

async function deleteP(p: any) {
  if (deletingId.value === p.id || lombaId.value == null) return;
  const ok = await notify.confirm({
    title: "Hapus Peserta",
    message: `Hapus ${p.nama} (${p.nomor}) dari lomba ini?`,
    variant: "danger",
    confirmText: "Hapus",
  });
  if (!ok) return;
  deletingId.value = p.id;
  const targetLombaId = lombaId.value;
  try {
    await $fetch(`/api/admin/pendaftar/${p.id}`, { method: "DELETE", credentials: "include" });
    const existing = pesertaByLomba.value[targetLombaId] ?? [];
    pesertaByLomba.value = {
      ...pesertaByLomba.value,
      [targetLombaId]: existing.filter((x) => x.id !== p.id),
    };
    notify.success(`Peserta "${p.nama}" dihapus`);
  } catch {
    notify.error("Gagal menghapus peserta");
  } finally {
    deletingId.value = null;
  }
}

// Copy from other lomba
const copySource = ref<any | null>(null);
const copying = ref(false);
const showCopyPicker = ref(false);
const copyPickerSearch = ref("");
const sourceLomba = computed(() => {
  if (!lombaId.value) return [];
  return sourceByLomba.value[lombaId.value] || [];
});
const filteredSourceLomba = computed(() => {
  const q = copyPickerSearch.value.trim().toLowerCase();
  if (!q) return sourceLomba.value;
  return sourceLomba.value.filter((s: any) => s.nama.toLowerCase().includes(q));
});
function pickSource(s: any) {
  showCopyPicker.value = false;
  copyPickerSearch.value = "";
  copySource.value = s;
}
function openCopyPicker() {
  copyPickerSearch.value = "";
  showCopyPicker.value = true;
}

async function runCopy() {
  if (copying.value || !copySource.value || !selectedLomba.value) return;
  copying.value = true;
  try {
    const res = await $fetch<any>(`/api/admin/lomba/${selectedLomba.value.id}/copy-from`, {
      method: "POST",
      body: { sourceLombaId: copySource.value.id },
      credentials: "include",
    });
    notify.success(
      `${res.copied} disalin · ${res.skippedDuplicate} duplikat · ${res.skippedKategori} kategori skip`
    );
    copySource.value = null;
    await refresh();
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } };
    notify.error(err.data?.statusMessage || "Gagal menyalin peserta");
  } finally {
    copying.value = false;
  }
}
</script>

<template>
  <AdminShell title="Input Manual Peserta" active-nav="/admin/input-manual">
    <StateError
      v-if="error"
      title="Gagal Memuat Input Manual"
      message="Data lomba & peserta tidak dapat dimuat saat ini."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <div v-else class="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
      <!-- Left: form column -->
      <div class="lg:col-span-2 space-y-4">
        <!-- Active lomba confirmation card -->
        <div
          v-if="selectedLomba"
          :key="selectedLomba.id"
          class="rounded-2xl overflow-hidden border shadow-sm transition-all"
          :class="[
            selectedLomba.status === 'aktif'
              ? 'bg-gradient-to-br from-green-50 to-emerald-50/70 border-green-200'
              : selectedLomba.status === 'selesai'
                ? 'bg-gradient-to-br from-slate-50 to-gray-50 border-slate-200'
                : 'bg-gradient-to-br from-amber-50 to-yellow-50/70 border-amber-200',
          ]"
          role="status"
          aria-live="polite"
        >
          <div
            :class="[
              'h-1.5',
              selectedLomba.status === 'aktif'
                ? 'bg-green-700'
                : selectedLomba.status === 'selesai'
                  ? 'bg-slate-600'
                  : 'bg-amber-700',
            ]"
          />
          <div class="p-4">
            <div class="flex items-start gap-3">
              <div class="text-3xl flex-shrink-0 leading-none mt-0.5" aria-hidden="true">
                {{ selectedLomba.emoji || "🎯" }}
              </div>
              <div class="flex-1 min-w-0">
                <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide mb-0.5">
                  Target Lomba Aktif
                </div>
                <div class="text-base sm:text-lg font-extrabold text-[#111827] leading-tight break-words">
                  {{ selectedLomba.nama }}
                </div>
              </div>
              <span
                :class="[
                  'px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider flex-shrink-0 flex items-center gap-1 text-white',
                  selectedLomba.status === 'aktif'
                    ? 'bg-green-700'
                    : selectedLomba.status === 'selesai'
                      ? 'bg-slate-600'
                      : 'bg-amber-700',
                ]"
              >
                <i
                  :class="[
                    'fas text-[9px]',
                    selectedLomba.status === 'aktif'
                      ? 'fa-circle-check'
                      : selectedLomba.status === 'selesai'
                        ? 'fa-flag-checkered'
                        : 'fa-pen-to-square',
                  ]"
                  aria-hidden="true"
                />
                <span>{{ selectedLomba.status }}</span>
              </span>
            </div>

            <div class="mt-3 pt-3 border-t border-black/5 flex items-center gap-x-4 gap-y-1 text-xs text-[#374151] flex-wrap">
              <span class="inline-flex items-center gap-1.5 tabular-nums">
                <i class="fas fa-users text-[#6B7280]" aria-hidden="true" />
                <strong class="text-[#111827]">{{ pesertaList.length }}</strong> peserta
              </span>
              <span class="inline-flex items-center gap-1.5 tabular-nums">
                <i class="fas fa-tag text-[#6B7280]" aria-hidden="true" />
                <strong class="text-[#111827]">{{ eligibleKats.length }}</strong> sub-kategori
              </span>
            </div>
          </div>
        </div>

        <div v-else class="rounded-2xl border-2 border-dashed border-[#D8DDE6] bg-white p-4">
          <div class="flex items-center gap-3 text-[#4B5563]">
            <div class="w-10 h-10 rounded-xl bg-[#F3F4F6] flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-arrow-down text-sm text-primary" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-sm font-extrabold text-[#111827]">Pilih lomba dulu</div>
              <div class="text-xs">Buka kategori di bawah untuk mulai menambahkan peserta.</div>
            </div>
          </div>
        </div>

        <!-- Entry Form Card -->
        <div class="card p-4 sm:p-5">
          <h2 class="text-base font-extrabold text-[#111827] mb-0.5 flex items-center gap-2">
            <i class="fas fa-user-plus text-primary text-sm" aria-hidden="true" />
            <span>Tambah Peserta Manual</span>
          </h2>
          <p class="text-xs text-[#4B5563] mb-4">
            Peserta langsung disetujui &amp; otomatis ditandai hadir. Field <span class="text-primary font-bold">*</span> wajib diisi.
          </p>

          <form class="space-y-4" @submit="submit">
            <!-- Accordion Lomba Picker -->
            <div>
              <span class="label">
                <i class="fas fa-layer-group text-primary text-xs mr-1" aria-hidden="true" />
                Pilih Kategori &amp; Lomba <span class="text-primary">*</span>
              </span>
              <div class="space-y-2 mt-1.5">
                <div
                  v-for="grp in katGroups"
                  :key="grp.key"
                  class="rounded-xl border-2 overflow-hidden transition-all"
                  :class="[
                    selectedKatGroup === grp.key ? 'border-primary shadow-sm' : 'border-[#E5E7EB] bg-white',
                    lombaByKatGroup[grp.key].length === 0 && 'opacity-50',
                  ]"
                >
                  <button
                    type="button"
                    class="w-full flex items-center gap-2.5 pr-3 text-left transition-colors disabled:cursor-not-allowed"
                    :class="expandedGroup === grp.key ? grp.headerBg : 'bg-white hover:bg-[#F9FAFB]'"
                    :disabled="lombaByKatGroup[grp.key].length === 0"
                    :aria-expanded="expandedGroup === grp.key"
                    :aria-controls="`acc-panel-${grp.key}`"
                    @click="toggleGroup(grp.key)"
                  >
                    <div :class="['w-1.5 self-stretch flex-shrink-0', grp.barColor]" aria-hidden="true" />
                    <div
                      :class="['w-9 h-9 my-2.5 rounded-xl flex items-center justify-center text-sm flex-shrink-0', grp.avatarBg]"
                      aria-hidden="true"
                    >
                      <i :class="['fas', grp.icon]" />
                    </div>
                    <div class="flex-1 min-w-0 py-2.5">
                      <div class="text-xs font-extrabold text-[#111827] uppercase tracking-wide truncate">
                        {{ grp.label }}
                      </div>
                      <div class="text-[11px] text-[#4B5563] truncate">{{ grp.ageRange }}</div>
                    </div>
                    <span class="text-[11px] font-bold text-[#374151] bg-white border border-[#E5E7EB] px-2 py-0.5 rounded-full flex-shrink-0 tabular-nums">
                      {{ lombaByKatGroup[grp.key].length }}
                    </span>
                    <i
                      :class="[
                        'fas fa-chevron-down text-[#4B5563] text-xs transition-transform duration-200 flex-shrink-0',
                        expandedGroup === grp.key ? 'rotate-180' : '',
                      ]"
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    v-if="expandedGroup === grp.key && lombaByKatGroup[grp.key].length > 0"
                    :id="`acc-panel-${grp.key}`"
                    class="border-t border-[#E5E7EB] bg-[#F9FAFB] p-2 space-y-1.5"
                  >
                    <button
                      v-for="l in lombaByKatGroup[grp.key]"
                      :key="l.id"
                      type="button"
                      :aria-pressed="lombaId === l.id"
                      :class="[
                        'w-full flex items-center gap-2.5 text-left rounded-xl border-2 px-3 py-2 transition-all',
                        lombaId === l.id
                          ? 'border-primary bg-[#FFF5F5] shadow-sm'
                          : 'border-[#E5E7EB] bg-white hover:border-[#CBD5E1]',
                      ]"
                      @click="pickLomba(l, grp.key)"
                    >
                      <div class="w-10 h-10 rounded-lg bg-[#FFF1F1] flex items-center justify-center text-xl flex-shrink-0" aria-hidden="true">
                        {{ l.emoji }}
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs font-extrabold truncate" :class="lombaId === l.id ? 'text-[#9D1010]' : 'text-[#111827]'">
                            {{ l.nama }}
                          </span>
                          <span v-if="l.status === 'selesai'" class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-slate-200 text-slate-700 flex-shrink-0">
                            Selesai
                          </span>
                          <span v-else-if="l.status === 'draft'" class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-100 text-amber-800 flex-shrink-0">
                            Draft
                          </span>
                        </div>
                        <div class="text-[11px] text-[#4B5563] mt-0.5 tabular-nums">
                          {{ pesertaByLomba[l.id]?.length || 0 }} peserta
                        </div>
                      </div>
                      <i
                        v-if="lombaId === l.id"
                        class="fas fa-circle-check text-primary flex-shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Sub-kategori -->
            <div>
              <span class="label">
                <i class="fas fa-tag text-primary text-xs mr-1" aria-hidden="true" />
                Sub-Kategori <span class="text-primary">*</span>
              </span>
              <div class="flex flex-col gap-2 mt-1">
                <button
                  v-for="k in eligibleKats"
                  :key="k.id"
                  type="button"
                  :aria-pressed="kategoriId === k.id"
                  class="w-full px-3.5 py-2.5 border-2 rounded-xl text-xs font-bold text-left flex items-center gap-2.5 transition-all"
                  :class="
                    kategoriId === k.id
                      ? 'bg-[#FFF5F5] border-primary text-[#9D1010]'
                      : 'bg-white border-[#E5E7EB] text-[#111827] hover:border-primary/50'
                  "
                  @click="selectKategori(k.id)"
                >
                  <div
                    :class="[
                      'w-6 h-6 rounded-full flex items-center justify-center text-[10px] flex-shrink-0',
                      kategoriId === k.id ? 'bg-primary text-white' : 'border-2 border-[#CBD5E1] text-transparent',
                    ]"
                    aria-hidden="true"
                  >
                    <i class="fas fa-check" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <div class="font-extrabold text-sm">{{ k.nama }}</div>
                    <div class="text-[11px] font-medium text-[#4B5563]">
                      {{ k.autoAge ? `Usia ${k.min}+ tahun · otomatis` : formatAgeRange(k.min, k.max) }}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <!-- Umur -->
            <div v-if="!skipUmur">
              <label :for="useFieldInput ? 'im-umur' : undefined" class="label">
                <i class="fas fa-cake-candles text-primary text-xs mr-1" aria-hidden="true" />
                Umur Peserta <span class="text-primary">*</span>
              </label>
              <div v-if="useFieldInput">
                <input
                  id="im-umur"
                  ref="ageFieldRef"
                  v-model.number="umur"
                  type="number"
                  inputmode="numeric"
                  :min="selectedKat?.min"
                  :max="selectedKat && selectedKat.max < 999 ? selectedKat.max : undefined"
                  :placeholder="selectedKat ? formatAgeRange(selectedKat.min, selectedKat.max) : ''"
                  :aria-invalid="!!umurError"
                  class="input text-center text-lg font-extrabold"
                  :class="umurError ? 'input-error' : ''"
                />
                <div v-if="umurError" class="field-hint is-error mt-1.5">
                  <i class="fas fa-triangle-exclamation" aria-hidden="true" /> {{ umurError }}
                </div>
              </div>
              <div v-else-if="selectedKat" class="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
                <button
                  v-for="a in eligibleAges"
                  :key="a"
                  type="button"
                  :aria-pressed="umur === a"
                  :class="[
                    'h-11 rounded-xl border-2 flex items-center justify-center font-extrabold text-sm transition-all tabular-nums',
                    umur === a
                      ? 'bg-primary border-primary text-white shadow-sm'
                      : 'bg-white border-[#D8DDE6] text-[#111827] hover:border-primary',
                  ]"
                  @click="umur = a"
                >
                  {{ a }}
                </button>
              </div>
            </div>
            <div v-else-if="selectedKat" class="notice notice-info !py-2.5 text-xs">
              <i class="fas fa-circle-info" aria-hidden="true" />
              <span>Otomatis dicatat usia {{ selectedKat.min }}+ tahun.</span>
            </div>

            <!-- Nama Lengkap -->
            <div>
              <label for="im-nama" class="label">Nama Lengkap <span class="text-primary">*</span></label>
              <input
                id="im-nama"
                ref="namaInputRef"
                v-model="nama"
                type="text"
                placeholder="Contoh: Budi Santoso"
                autocomplete="off"
                class="input"
              />
            </div>

            <!-- Jenis Kelamin -->
            <div>
              <span class="label">Jenis Kelamin <span class="text-primary">*</span></span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  :aria-pressed="jenisKelamin === 'L'"
                  :class="[
                    'px-3 py-2.5 border-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 min-h-[44px] transition-all',
                    jenisKelamin === 'L' ? 'bg-primary border-primary text-white shadow-sm' : 'bg-white border-[#D8DDE6] text-[#111827]',
                  ]"
                  @click="jenisKelamin = 'L'"
                >
                  <i class="fas fa-mars" aria-hidden="true" /> Laki-laki
                </button>
                <button
                  type="button"
                  :aria-pressed="jenisKelamin === 'P'"
                  :class="[
                    'px-3 py-2.5 border-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 min-h-[44px] transition-all',
                    jenisKelamin === 'P' ? 'bg-primary border-primary text-white shadow-sm' : 'bg-white border-[#D8DDE6] text-[#111827]',
                  ]"
                  @click="jenisKelamin = 'P'"
                >
                  <i class="fas fa-venus" aria-hidden="true" /> Perempuan
                </button>
              </div>
            </div>

            <button type="submit" :disabled="submitting" class="btn btn-primary btn-block">
              <i class="fas" :class="submitting ? 'fa-spinner fa-spin' : 'fa-plus'" aria-hidden="true" />
              <span>{{ submitting ? "Menambahkan..." : "Tambah Peserta" }}</span>
            </button>
          </form>
        </div>

        <!-- Copy From Other Lomba -->
        <button
          v-if="sourceLomba.length > 0"
          type="button"
          class="card p-4 w-full text-left hover:border-primary transition-colors cursor-pointer"
          @click="openCopyPicker"
        >
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-copy" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-xs sm:text-sm font-extrabold text-[#111827]">Salin Peserta dari Lomba Lain</div>
              <div class="text-xs text-[#4B5563]">{{ sourceLomba.length }} lomba dengan kategori sama siap disalin</div>
            </div>
            <i class="fas fa-chevron-right text-[#6B7280] text-xs" aria-hidden="true" />
          </div>
        </button>
      </div>

      <!-- Right: Live Peserta List -->
      <div class="lg:col-span-3">
        <div class="card p-4 sm:p-5">
          <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
            <h2 class="text-sm font-extrabold text-[#111827] flex items-center gap-1.5">
              <i class="fas fa-clipboard-list text-primary" aria-hidden="true" />
              <span>Daftar Peserta</span>
              <span class="text-[#4B5563] font-semibold tabular-nums">
                ({{ sortedPeserta.length }}<template v-if="filterLabel && sortedPeserta.length !== pesertaList.length">/{{ pesertaList.length }}</template>)
              </span>
            </h2>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="isExporting || sortedPeserta.length === 0"
                title="Download gambar daftar peserta (PNG)"
                aria-label="Download gambar PNG"
                @click="exportImage"
              >
                <i :class="['fas', isExporting ? 'fa-spinner fa-spin' : 'fa-image']" aria-hidden="true" />
                <span>{{ isExporting ? "Render..." : "Image" }}</span>
              </button>
              <div class="inline-flex border border-[#D8DDE6] rounded-lg overflow-hidden bg-white" role="group" aria-label="Urutkan peserta">
                <button
                  type="button"
                  :aria-pressed="sortMode === 'nama'"
                  :class="['px-2.5 py-1.5 text-xs font-bold transition-colors', sortMode === 'nama' ? 'bg-primary text-white' : 'text-[#4B5563] hover:text-primary']"
                  @click="sortMode = 'nama'"
                >
                  A–Z
                </button>
                <button
                  type="button"
                  :aria-pressed="sortMode === 'umur'"
                  :class="['px-2.5 py-1.5 text-xs font-bold border-l border-[#D8DDE6] transition-colors', sortMode === 'umur' ? 'bg-primary text-white' : 'text-[#4B5563] hover:text-primary']"
                  @click="sortMode = 'umur'"
                >
                  Umur
                </button>
              </div>
            </div>
          </div>

          <div
            v-if="filterLabel"
            class="flex items-center justify-between gap-2 mb-3 px-3 py-2 bg-[#FFF5F5] border border-[#FECACA] rounded-xl"
          >
            <span class="text-xs text-[#9D1010] font-semibold flex items-center gap-1.5">
              <i class="fas fa-filter text-[10px]" aria-hidden="true" />
              <span>Filter: <strong>{{ filterLabel }}</strong></span>
            </span>
            <button
              type="button"
              class="text-xs font-bold text-[#9D1010] hover:underline flex items-center gap-1"
              @click="showAllList = true"
            >
              <i class="fas fa-xmark" aria-hidden="true" /> Lihat semua
            </button>
          </div>
          <div v-else-if="showAllList && kategoriId" class="flex items-center justify-between gap-2 mb-3 text-xs text-[#4B5563]">
            <span>Menampilkan semua peserta lomba ini</span>
            <button type="button" class="text-primary font-bold hover:underline" @click="showAllList = false">
              Filter sesuai form
            </button>
          </div>

          <div v-if="sortedPeserta.length === 0 && !filterLabel" class="text-center py-10 text-[#4B5563] text-sm">
            <i class="fas fa-user-plus text-3xl text-[#CBD5E1] mb-2 block" aria-hidden="true" />
            <strong class="text-[#111827]">Belum ada peserta disetujui</strong>
            <p class="text-xs mt-1">Tambahkan peserta melalui form — peserta baru otomatis tampil di sini.</p>
          </div>
          <div v-else-if="sortedPeserta.length === 0" class="text-center py-10 text-[#4B5563] text-sm">
            <i class="fas fa-filter-circle-xmark text-3xl text-[#CBD5E1] mb-2 block" aria-hidden="true" />
            <strong class="text-[#111827]">Belum ada peserta {{ filterLabel }}</strong>
            <p class="text-xs mt-1">Tambahkan peserta baru atau klik "Lihat semua" untuk melihat kategori lain.</p>
          </div>

          <div v-else class="space-y-2 lg:max-h-[65vh] lg:overflow-y-auto pr-0.5">
            <div
              v-for="p in sortedPeserta"
              :key="p.id"
              class="pendaftar-card"
              :style="{ '--accent': p.sumber === 'manual' ? '#D97706' : '#CBD5E1' }"
            >
              <div class="pc-top items-center">
                <div class="pc-avatar" aria-hidden="true">{{ getInitials(p.nama) }}</div>
                <div class="pc-identity">
                  <div class="pc-nama">{{ p.nama }}</div>
                  <div class="text-xs text-[#4B5563] mt-0.5">
                    {{ p.umur }} th · {{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}
                  </div>
                </div>
                <div class="pc-actions">
                  <button
                    type="button"
                    class="icon-action danger"
                    title="Hapus peserta"
                    :aria-label="`Hapus ${p.nama}`"
                    :disabled="deletingId === p.id"
                    @click="deleteP(p)"
                  >
                    <i :class="['fas', deletingId === p.id ? 'fa-spinner fa-spin' : 'fa-trash']" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div class="pc-meta text-[#4B5563]">
                <span class="pc-meta-item font-semibold">
                  <i class="fas fa-tag text-[10px] text-primary" aria-hidden="true" /> {{ p.kategori }}
                </span>
                <span class="pc-meta-item ml-auto">
                  <i :class="SUMBER_CONST[p.sumber as 'publik' | 'manual']?.icon || 'fas fa-user'" aria-hidden="true" />
                  <span>{{ SUMBER_CONST[p.sumber as "publik" | "manual"]?.label || p.sumber }}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Copy Confirm Modal (z-50 so z-9999 error toasts stay visible!) -->
    <Teleport to="body">
      <div
        v-if="copySource"
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-confirm-title"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
        @click="!copying && (copySource = null)"
      >
        <div class="bg-white rounded-2xl max-w-[420px] w-full overflow-hidden shadow-2xl border border-[#E6E9EF]" @click.stop>
          <div class="p-5 flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#DBEAFE] text-[#1E40AF] flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-copy text-lg" />
            </div>
            <div class="flex-1 min-w-0">
              <h3 id="copy-confirm-title" class="text-base font-extrabold text-[#111827]">Salin Peserta?</h3>
              <p class="text-xs sm:text-sm text-[#4B5563] mt-1 leading-relaxed">
                Salin peserta dari <strong>{{ copySource.nama }}</strong> ke <strong>{{ selectedLomba?.nama }}</strong>?
                Hanya peserta dengan kategori yang sesuai yang disalin (duplikat dilewati).
              </p>
            </div>
          </div>
          <div class="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#E5E7EB] flex gap-2 justify-end">
            <button type="button" class="btn btn-secondary btn-sm" :disabled="copying" @click="copySource = null">
              Batal
            </button>
            <button type="button" class="btn btn-primary btn-sm" :disabled="copying" @click="runCopy">
              <i class="fas" :class="copying ? 'fa-spinner fa-spin' : 'fa-copy'" aria-hidden="true" />
              <span>{{ copying ? "Menyalin..." : "Ya, Salin" }}</span>
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Copy Source Picker Modal (z-50) -->
    <Teleport to="body">
      <div
        v-if="showCopyPicker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-picker-title"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
        @click="showCopyPicker = false"
      >
        <div
          class="bg-white rounded-2xl max-w-[500px] w-full max-h-[82vh] overflow-hidden flex flex-col shadow-2xl border border-[#E6E9EF]"
          @click.stop
        >
          <div class="p-5 border-b border-[#E5E7EB] flex items-start justify-between gap-3 flex-shrink-0">
            <div class="flex-1 min-w-0">
              <h3 id="copy-picker-title" class="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <i class="fas fa-copy text-primary" aria-hidden="true" /> Pilih Lomba Sumber
              </h3>
              <p class="text-xs text-[#4B5563] mt-1 leading-relaxed">
                Salin peserta ke <strong>{{ selectedLomba?.nama }}</strong>.
              </p>
            </div>
            <button
              type="button"
              class="w-9 h-9 rounded-xl bg-[#F3F4F6] text-[#4B5563] flex items-center justify-center flex-shrink-0 hover:bg-[#E5E7EB]"
              aria-label="Tutup"
              @click="showCopyPicker = false"
            >
              <i class="fas fa-xmark" aria-hidden="true" />
            </button>
          </div>
          <div class="p-3 border-b border-[#E5E7EB] flex-shrink-0">
            <div class="relative">
              <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] text-xs" aria-hidden="true" />
              <input
                v-model="copyPickerSearch"
                type="search"
                placeholder="Cari nama lomba sumber..."
                aria-label="Cari nama lomba sumber"
                class="input !py-2 !pl-9 !pr-9 text-xs"
              />
              <button
                v-if="copyPickerSearch"
                type="button"
                aria-label="Bersihkan pencarian"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center"
                @click="copyPickerSearch = ''"
              >
                <i class="fas fa-xmark text-xs" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div class="flex-1 overflow-y-auto p-3 space-y-1.5">
            <button
              v-for="s in filteredSourceLomba"
              :key="s.id"
              type="button"
              class="w-full text-left p-3 border border-[#E5E7EB] rounded-xl hover:border-primary hover:bg-[#FFF5F5] transition-colors flex items-center gap-3"
              @click="pickSource(s)"
            >
              <div class="text-2xl flex-shrink-0" aria-hidden="true">{{ s.emoji }}</div>
              <div class="flex-1 min-w-0">
                <div class="text-sm font-bold text-[#111827] truncate">{{ s.nama }}</div>
                <div class="text-xs text-[#4B5563] tabular-nums">{{ s.count }} peserta siap disalin</div>
              </div>
              <i class="fas fa-chevron-right text-[#6B7280] text-xs flex-shrink-0" aria-hidden="true" />
            </button>
            <div v-if="filteredSourceLomba.length === 0" class="text-center py-10 text-[#4B5563] text-xs">
              <i class="fas fa-search text-2xl text-[#CBD5E1] mb-2 block" aria-hidden="true" />
              <strong class="text-[#111827]">Tidak ada lomba yang cocok</strong>
            </div>
          </div>
          <div class="p-3 border-t border-[#E5E7EB] text-xs text-[#4B5563] text-center flex-shrink-0 bg-[#F9FAFB]">
            <i class="fas fa-circle-info mr-1" aria-hidden="true" /> Nama duplikat akan dilewati otomatis
          </div>
        </div>
      </div>
    </Teleport>
  </AdminShell>

  <!-- Branded off-screen printable card for PNG export (720px, consistent with juara & peserta detail) -->
  <div
    v-if="hiddenPrintData"
    aria-hidden="true"
    style="position: fixed; left: -10000px; top: 0; pointer-events: none;"
  >
    <div ref="hiddenPrint" class="im-print-card">
      <div class="im-print-header">
        <span class="im-print-emoji">{{ hiddenPrintData.lombaEmoji }}</span>
        <div>
          <h1 class="im-print-title">{{ hiddenPrintData.lombaNama }}</h1>
          <div class="im-print-sub">
            {{ hiddenPrintData.totalPeserta }} peserta · {{ hiddenPrintData.filterLabel }} · {{ hiddenPrintData.tanggalCetak }}
          </div>
        </div>
      </div>
      <div class="im-print-body">
        <table class="im-print-table">
          <thead>
            <tr>
              <th class="im-print-th-no">No</th>
              <th class="im-print-th-nama">Nama Peserta</th>
              <th class="im-print-th-jk">JK</th>
              <th class="im-print-th-umur">Umur</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(p, i) in hiddenPrintData.peserta" :key="p.id">
              <td class="im-print-td-no">{{ i + 1 }}</td>
              <td class="im-print-td-nama">{{ p.nama }}</td>
              <td class="im-print-td-jk">{{ p.jenisKelamin }}</td>
              <td class="im-print-td-umur">{{ p.umur }} th</td>
            </tr>
          </tbody>
        </table>
        <p class="im-print-footer">Daftar Peserta · {{ hiddenPrintData.lombaNama }}</p>
      </div>
    </div>
  </div>
</template>

<style>
.im-print-card {
  background: #FFFFFF;
  border: 1px solid #E5E7EB;
  border-radius: 12px;
  overflow: hidden;
  width: 720px;
  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
  color: #1F2937;
}
.im-print-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 24px;
  background: linear-gradient(135deg, #D91B1B 0%, #9D1010 100%);
  color: #FFFFFF;
}
.im-print-emoji { font-size: 34px; line-height: 1; flex-shrink: 0; }
.im-print-title { font-size: 22px; font-weight: 800; margin: 0; color: #FFFFFF; }
.im-print-sub { font-size: 12px; color: rgba(255, 255, 255, 0.9); margin-top: 3px; }
.im-print-body { padding: 20px 24px; font-size: 13px; }
.im-print-table { width: 100%; border-collapse: collapse; font-size: 12px; table-layout: fixed; }
.im-print-table thead { background: #FEF2F2; }
.im-print-th-no, .im-print-th-nama, .im-print-th-jk, .im-print-th-umur {
  padding: 9px 10px; text-align: left; font-weight: 800; color: #9D1010;
  font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;
  border-bottom: 1.5px solid #FECACA;
}
.im-print-th-no { width: 48px; }
.im-print-th-jk { width: 52px; }
.im-print-th-umur { width: 76px; }
.im-print-td-no, .im-print-td-nama, .im-print-td-jk, .im-print-td-umur {
  padding: 9px 10px; border-bottom: 1px solid #F3F4F6; font-variant-numeric: tabular-nums;
}
.im-print-td-no { color: #6B7280; }
.im-print-td-nama { font-weight: 700; color: #111827; word-break: break-word; }
.im-print-td-jk { font-weight: 700; color: #374151; }
.im-print-td-umur { color: #374151; }
.im-print-footer {
  margin: 18px 0 0; padding-top: 12px; border-top: 1px dashed #E5E7EB;
  font-size: 11px; color: #6B7280; text-align: center;
}
</style>
