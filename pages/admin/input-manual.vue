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
  { barColor: "bg-[#0B4F3A]", avatarBg: "bg-[#E3F2EC] text-[#0B4F3A]", headerBg: "bg-[#E3F2EC]/55" },
  { barColor: "bg-[#0E6B74]", avatarBg: "bg-[#E7F6F8] text-[#0E6B74]", headerBg: "bg-[#E7F6F8]/55" },
  { barColor: "bg-[#9A5804]", avatarBg: "bg-[#FEF6E4] text-[#9A5804]", headerBg: "bg-[#FEF6E4]/65" },
  { barColor: "bg-[#C8321A]", avatarBg: "bg-[#FDF0EC] text-[#C8321A]", headerBg: "bg-[#FDF0EC]/65" },
  { barColor: "bg-[#063325]", avatarBg: "bg-[#EBF2EE] text-[#0B4F3A]", headerBg: "bg-[#EBF2EE]/75" },
  { barColor: "bg-[#0E6B74]", avatarBg: "bg-[#E7F6F8] text-[#0E6B74]", headerBg: "bg-[#E7F6F8]/55" },
  { barColor: "bg-[#9A5804]", avatarBg: "bg-[#FEF6E4] text-[#9A5804]", headerBg: "bg-[#FEF6E4]/65" },
  { barColor: "bg-[#0B4F3A]", avatarBg: "bg-[#E3F2EC] text-[#0B4F3A]", headerBg: "bg-[#E3F2EC]/55" },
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
        <!-- Active Target Lomba Card (Deep Zamrud Hero) -->
        <div
          v-if="selectedLomba"
          :key="selectedLomba.id"
          class="rounded-2xl overflow-hidden border transition-all"
          :class="[
            selectedLomba.status === 'aktif'
              ? 'bg-[#0B4F3A] border-[#063325] text-white'
              : selectedLomba.status === 'selesai'
                ? 'bg-[#0E6B74] border-[#095159] text-white'
                : 'bg-[#FEF6E4] border-[#F4B63D] text-[#11221C]',
          ]"
          role="status"
          aria-live="polite"
        >
          <div class="p-5">
            <div class="flex items-start gap-3">
              <div
                class="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
                :class="selectedLomba.status === 'draft' ? 'bg-white border border-[#F4D58D]' : 'bg-white/10'"
                aria-hidden="true"
              >
                {{ selectedLomba.emoji || "🎯" }}
              </div>
              <div class="flex-1 min-w-0">
                <div
                  class="text-[10.5px] font-semibold uppercase tracking-[0.08em] mb-0.5"
                  :class="selectedLomba.status === 'draft' ? 'text-[#9A5804]' : 'text-[#F4B63D]'"
                >
                  Target Lomba Aktif
                </div>
                <div class="text-base sm:text-lg font-semibold leading-tight break-words tracking-tight">
                  {{ selectedLomba.nama }}
                </div>
              </div>
              <span
                :class="[
                  'px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider flex-shrink-0 flex items-center gap-1',
                  selectedLomba.status === 'aktif'
                    ? 'bg-[#063325] text-[#F4B63D]'
                    : selectedLomba.status === 'selesai'
                      ? 'bg-white/15 text-white'
                      : 'bg-[#9A5804] text-white',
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

            <div
              class="mt-4 pt-3.5 border-t flex items-center gap-x-4 gap-y-1 text-xs flex-wrap"
              :class="selectedLomba.status === 'draft' ? 'border-[#F4D58D] text-[#475B53]' : 'border-white/15 text-[#D1FAE5]'"
            >
              <span class="inline-flex items-center gap-1.5 tabular-nums">
                <i class="fas fa-users opacity-80" aria-hidden="true" />
                <strong :class="selectedLomba.status === 'draft' ? 'text-[#11221C]' : 'text-white'">{{ pesertaList.length }}</strong> peserta
              </span>
              <span class="inline-flex items-center gap-1.5 tabular-nums">
                <i class="fas fa-tag opacity-80" aria-hidden="true" />
                <strong :class="selectedLomba.status === 'draft' ? 'text-[#11221C]' : 'text-white'">{{ eligibleKats.length }}</strong> sub-kategori
              </span>
            </div>
          </div>
        </div>

        <div v-else class="rounded-2xl border-2 border-dashed border-[#D6E2DC] bg-white p-4">
          <div class="flex items-center gap-3 text-[#475B53]">
            <div class="w-10 h-10 rounded-xl bg-[#E3F2EC] flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-arrow-down text-sm text-[#0B4F3A]" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold text-[#11221C]">Pilih lomba dulu</div>
              <div class="text-xs">Buka kategori di bawah untuk mulai menambahkan peserta.</div>
            </div>
          </div>
        </div>

        <!-- Entry Form Card -->
        <div class="card p-5">
          <h2 class="text-base font-semibold text-[#11221C] mb-0.5 flex items-center gap-2">
            <i class="fas fa-user-plus text-[#0B4F3A] text-sm" aria-hidden="true" />
            <span>Tambah Peserta Manual</span>
          </h2>
          <p class="text-xs text-[#475B53] mb-4">
            Peserta langsung disetujui &amp; otomatis ditandai hadir. Field <span class="text-[#C8321A] font-semibold">*</span> wajib diisi.
          </p>

          <form class="space-y-4" @submit="submit">
            <!-- Accordion Lomba Picker -->
            <div>
              <span class="label">
                <i class="fas fa-layer-group text-[#0B4F3A] text-xs mr-1" aria-hidden="true" />
                Pilih Kategori &amp; Lomba <span class="text-[#C8321A]">*</span>
              </span>
              <div class="space-y-2 mt-1.5">
                <div
                  v-for="grp in katGroups"
                  :key="grp.key"
                  class="rounded-2xl border overflow-hidden transition-all"
                  :class="[
                    selectedKatGroup === grp.key ? 'border-[#0B4F3A] ring-1 ring-[#0B4F3A]' : 'border-[#D6E2DC] bg-white',
                    lombaByKatGroup[grp.key].length === 0 && 'opacity-50',
                  ]"
                >
                  <button
                    type="button"
                    class="w-full flex items-center gap-2.5 pr-3 text-left transition-colors disabled:cursor-not-allowed"
                    :class="expandedGroup === grp.key ? grp.headerBg : 'bg-white hover:bg-[#F5F8F6]'"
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
                      <div class="text-xs font-semibold text-[#11221C] uppercase tracking-wide truncate">
                        {{ grp.label }}
                      </div>
                      <div class="text-[11px] text-[#5A6E66] truncate">{{ grp.ageRange }}</div>
                    </div>
                    <span class="text-[11px] font-semibold text-[#475B53] bg-white border border-[#D6E2DC] px-2.5 py-0.5 rounded-full flex-shrink-0 tabular-nums">
                      {{ lombaByKatGroup[grp.key].length }}
                    </span>
                    <i
                      :class="[
                        'fas fa-chevron-down text-[#5A6E66] text-xs transition-transform duration-200 flex-shrink-0',
                        expandedGroup === grp.key ? 'rotate-180' : '',
                      ]"
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    v-if="expandedGroup === grp.key && lombaByKatGroup[grp.key].length > 0"
                    :id="`acc-panel-${grp.key}`"
                    class="border-t border-[#D6E2DC] bg-[#F5F8F6] p-2 space-y-1.5"
                  >
                    <button
                      v-for="l in lombaByKatGroup[grp.key]"
                      :key="l.id"
                      type="button"
                      :aria-pressed="lombaId === l.id"
                      :class="[
                        'w-full flex items-center gap-2.5 text-left rounded-xl border px-3 py-2 transition-all',
                        lombaId === l.id
                          ? 'border-[#0B4F3A] bg-[#E3F2EC] ring-1 ring-[#0B4F3A]'
                          : 'border-[#D6E2DC] bg-white hover:border-[#0B4F3A]/60',
                      ]"
                      @click="pickLomba(l, grp.key)"
                    >
                      <div class="w-10 h-10 rounded-xl bg-white border border-[#D6E2DC] flex items-center justify-center text-xl flex-shrink-0" aria-hidden="true">
                        {{ l.emoji }}
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs font-semibold truncate" :class="lombaId === l.id ? 'text-[#0B4F3A]' : 'text-[#11221C]'">
                            {{ l.nama }}
                          </span>
                          <span v-if="l.status === 'selesai'" class="px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase bg-[#E7F6F8] text-[#0E6B74] flex-shrink-0">
                            Selesai
                          </span>
                          <span v-else-if="l.status === 'draft'" class="px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase bg-[#FEF6E4] text-[#9A5804] flex-shrink-0">
                            Draft
                          </span>
                        </div>
                        <div class="text-[11px] text-[#5A6E66] mt-0.5 tabular-nums">
                          {{ pesertaByLomba[l.id]?.length || 0 }} peserta
                        </div>
                      </div>
                      <i
                        v-if="lombaId === l.id"
                        class="fas fa-circle-check text-[#0B4F3A] flex-shrink-0"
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
                <i class="fas fa-tag text-[#0B4F3A] text-xs mr-1" aria-hidden="true" />
                Sub-Kategori <span class="text-[#C8321A]">*</span>
              </span>
              <div class="flex flex-col gap-2 mt-1">
                <button
                  v-for="k in eligibleKats"
                  :key="k.id"
                  type="button"
                  :aria-pressed="kategoriId === k.id"
                  class="w-full px-3.5 py-2.5 border rounded-xl text-xs font-semibold text-left flex items-center gap-2.5 transition-all"
                  :class="
                    kategoriId === k.id
                      ? 'bg-[#E3F2EC] border-[#0B4F3A] text-[#0B4F3A] ring-1 ring-[#0B4F3A]'
                      : 'bg-white border-[#D6E2DC] text-[#11221C] hover:border-[#0B4F3A]/60'
                  "
                  @click="selectKategori(k.id)"
                >
                  <div
                    :class="[
                      'w-6 h-6 rounded-full flex items-center justify-center text-[10px] flex-shrink-0',
                      kategoriId === k.id ? 'bg-[#0B4F3A] text-white' : 'border-2 border-[#B8CBC1] text-transparent',
                    ]"
                    aria-hidden="true"
                  >
                    <i class="fas fa-check" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <div class="font-semibold text-sm">{{ k.nama }}</div>
                    <div class="text-[11px] font-normal text-[#475B53]">
                      {{ k.autoAge ? `Usia ${k.min}+ tahun · otomatis` : formatAgeRange(k.min, k.max) }}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <!-- Umur -->
            <div v-if="!skipUmur">
              <label :for="useFieldInput ? 'im-umur' : undefined" class="label">
                <i class="fas fa-cake-candles text-[#0B4F3A] text-xs mr-1" aria-hidden="true" />
                Umur Peserta <span class="text-[#C8321A]">*</span>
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
                  class="input text-center text-lg font-semibold"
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
                    'h-11 rounded-xl border flex items-center justify-center font-semibold text-sm transition-all tabular-nums',
                    umur === a
                      ? 'bg-[#C8321A] border-[#C8321A] text-white shadow-sm'
                      : 'bg-white border-[#D6E2DC] text-[#11221C] hover:border-[#0B4F3A]',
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
              <label for="im-nama" class="label">Nama Lengkap <span class="text-[#C8321A]">*</span></label>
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
              <span class="label">Jenis Kelamin <span class="text-[#C8321A]">*</span></span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  :aria-pressed="jenisKelamin === 'L'"
                  :class="[
                    'px-3 py-2.5 border rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 min-h-[44px] transition-all',
                    jenisKelamin === 'L'
                      ? 'bg-[#E3F2EC] border-[#0B4F3A] text-[#0B4F3A] ring-1 ring-[#0B4F3A]'
                      : 'bg-white border-[#D6E2DC] text-[#475B53] hover:border-[#0B4F3A]',
                  ]"
                  @click="jenisKelamin = 'L'"
                >
                  <i class="fas fa-mars" aria-hidden="true" /> Laki-laki
                </button>
                <button
                  type="button"
                  :aria-pressed="jenisKelamin === 'P'"
                  :class="[
                    'px-3 py-2.5 border rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 min-h-[44px] transition-all',
                    jenisKelamin === 'P'
                      ? 'bg-[#E3F2EC] border-[#0B4F3A] text-[#0B4F3A] ring-1 ring-[#0B4F3A]'
                      : 'bg-white border-[#D6E2DC] text-[#475B53] hover:border-[#0B4F3A]',
                  ]"
                  @click="jenisKelamin = 'P'"
                >
                  <i class="fas fa-venus" aria-hidden="true" /> Perempuan
                </button>
              </div>
            </div>

            <button type="submit" :disabled="submitting" class="btn btn-primary btn-block">
              <i class="fas" :class="submitting ? 'fa-spinner fa-spin' : 'fa-plus'" aria-hidden="true" />
              <span>{{ submitting ? "Menambahkan..." : "Simpan & Tandai Hadir" }}</span>
            </button>
          </form>
        </div>

        <!-- Copy From Other Lomba -->
        <button
          v-if="sourceLomba.length > 0"
          type="button"
          class="card p-4 w-full text-left hover:border-[#0B4F3A] transition-colors cursor-pointer"
          @click="openCopyPicker"
        >
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#E7F6F8] text-[#0E6B74] flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-copy" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-xs sm:text-sm font-semibold text-[#11221C]">Salin Peserta dari Lomba Lain</div>
              <div class="text-xs text-[#475B53]">{{ sourceLomba.length }} lomba dengan kategori sama siap disalin</div>
            </div>
            <i class="fas fa-chevron-right text-[#5A6E66] text-xs" aria-hidden="true" />
          </div>
        </button>
      </div>

      <!-- Right: Live Peserta List -->
      <div class="lg:col-span-3">
        <div class="card overflow-hidden">
          <div class="bg-[#EBF2EE] border-b border-[#D6E2DC] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 flex-wrap">
            <h2 class="text-sm font-semibold text-[#11221C] flex items-center gap-2">
              <i class="fas fa-clipboard-list text-[#0B4F3A]" aria-hidden="true" />
              <span>Daftar Peserta Live</span>
              <span class="text-[#0B4F3A] bg-white border border-[#D6E2DC] text-xs font-semibold px-2.5 py-0.5 rounded-full tabular-nums">
                {{ sortedPeserta.length }}<template v-if="filterLabel && sortedPeserta.length !== pesertaList.length">/{{ pesertaList.length }}</template>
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
              <div class="inline-flex border border-[#D6E2DC] rounded-full overflow-hidden bg-white p-0.5" role="group" aria-label="Urutkan peserta">
                <button
                  type="button"
                  :aria-pressed="sortMode === 'nama'"
                  :class="['px-3 py-1 rounded-full text-xs font-semibold transition-colors', sortMode === 'nama' ? 'bg-[#0B4F3A] text-white' : 'text-[#475B53] hover:text-[#0B4F3A]']"
                  @click="sortMode = 'nama'"
                >
                  A–Z
                </button>
                <button
                  type="button"
                  :aria-pressed="sortMode === 'umur'"
                  :class="['px-3 py-1 rounded-full text-xs font-semibold transition-colors', sortMode === 'umur' ? 'bg-[#0B4F3A] text-white' : 'text-[#475B53] hover:text-[#0B4F3A]']"
                  @click="sortMode = 'umur'"
                >
                  Umur
                </button>
              </div>
            </div>
          </div>

          <div class="p-4 sm:p-5">
            <div
              v-if="filterLabel"
              class="flex items-center justify-between gap-2 mb-3.5 px-3.5 py-2.5 bg-[#E3F2EC] border border-[#B4DCCB] rounded-xl"
            >
              <span class="text-xs text-[#0B4F3A] font-medium flex items-center gap-1.5">
                <i class="fas fa-filter text-[10px]" aria-hidden="true" />
                <span>Filter: <strong>{{ filterLabel }}</strong></span>
              </span>
              <button
                type="button"
                class="text-xs font-semibold text-[#0B4F3A] hover:underline flex items-center gap-1"
                @click="showAllList = true"
              >
                <i class="fas fa-xmark" aria-hidden="true" /> Lihat semua
              </button>
            </div>
            <div v-else-if="showAllList && kategoriId" class="flex items-center justify-between gap-2 mb-3.5 text-xs text-[#475B53]">
              <span>Menampilkan semua peserta lomba ini</span>
              <button type="button" class="text-[#0B4F3A] font-semibold hover:underline" @click="showAllList = false">
                Filter sesuai form
              </button>
            </div>

            <div v-if="sortedPeserta.length === 0 && !filterLabel" class="text-center py-10 text-[#475B53] text-sm">
              <i class="fas fa-user-plus text-3xl text-[#B8CBC1] mb-2 block" aria-hidden="true" />
              <strong class="text-[#11221C]">Belum ada peserta disetujui</strong>
              <p class="text-xs mt-1">Tambahkan peserta melalui form — peserta baru otomatis tampil di sini.</p>
            </div>
            <div v-else-if="sortedPeserta.length === 0" class="text-center py-10 text-[#475B53] text-sm">
              <i class="fas fa-filter-circle-xmark text-3xl text-[#B8CBC1] mb-2 block" aria-hidden="true" />
              <strong class="text-[#11221C]">Belum ada peserta {{ filterLabel }}</strong>
              <p class="text-xs mt-1">Tambahkan peserta baru atau klik "Lihat semua" untuk melihat kategori lain.</p>
            </div>

            <div v-else class="space-y-2 lg:max-h-[65vh] lg:overflow-y-auto pr-0.5">
              <div
                v-for="p in sortedPeserta"
                :key="p.id"
                class="pendaftar-card"
                :style="{ '--accent': p.sumber === 'manual' ? '#F4B63D' : '#0B4F3A' }"
              >
                <div class="pc-top items-center">
                  <div class="pc-avatar" aria-hidden="true">{{ getInitials(p.nama) }}</div>
                  <div class="pc-identity">
                    <div class="pc-nama">{{ p.nama }}</div>
                    <div class="text-xs text-[#475B53] mt-0.5">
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
                <div class="pc-meta text-[#475B53]">
                  <span class="pc-meta-item font-semibold">
                    <i class="fas fa-tag text-[10px] text-[#0B4F3A]" aria-hidden="true" /> {{ p.kategori }}
                  </span>
                  <span
                    class="ml-auto inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold"
                    :class="p.sumber === 'manual' ? 'bg-[#FEF6E4] text-[#9A5804]' : 'bg-[#E3F2EC] text-[#0B4F3A]'"
                  >
                    <i :class="SUMBER_CONST[p.sumber as 'publik' | 'manual']?.icon || 'fas fa-user'" aria-hidden="true" />
                    <span>{{ SUMBER_CONST[p.sumber as "publik" | "manual"]?.label || p.sumber }}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Copy Confirm Modal (z-50) -->
    <Teleport to="body">
      <div
        v-if="copySource"
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-confirm-title"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#041E16]/60 backdrop-blur-[2px]"
        @click="!copying && (copySource = null)"
      >
        <div class="bg-white rounded-2xl max-w-[420px] w-full overflow-hidden shadow-2xl border border-[#D6E2DC]" @click.stop>
          <div class="p-5 flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#E7F6F8] text-[#0E6B74] flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-copy text-lg" />
            </div>
            <div class="flex-1 min-w-0">
              <h3 id="copy-confirm-title" class="text-base font-semibold text-[#11221C]">Salin Peserta?</h3>
              <p class="text-xs sm:text-sm text-[#475B53] mt-1 leading-relaxed">
                Salin peserta dari <strong>{{ copySource.nama }}</strong> ke <strong>{{ selectedLomba?.nama }}</strong>?
                Hanya peserta dengan kategori yang sesuai yang disalin (duplikat dilewati).
              </p>
            </div>
          </div>
          <div class="px-5 py-3.5 bg-[#F5F8F6] border-t border-[#D6E2DC] flex gap-2 justify-end">
            <button type="button" class="btn btn-secondary btn-sm" :disabled="copying" @click="copySource = null">
              Batal
            </button>
            <button type="button" class="btn btn-emerald btn-sm" :disabled="copying" @click="runCopy">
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
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#041E16]/60 backdrop-blur-[2px]"
        @click="showCopyPicker = false"
      >
        <div
          class="bg-white rounded-2xl max-w-[500px] w-full max-h-[82vh] overflow-hidden flex flex-col shadow-2xl border border-[#D6E2DC]"
          @click.stop
        >
          <div class="p-5 border-b border-[#D6E2DC] flex items-start justify-between gap-3 flex-shrink-0">
            <div class="flex-1 min-w-0">
              <h3 id="copy-picker-title" class="text-base font-semibold text-[#11221C] flex items-center gap-2">
                <i class="fas fa-copy text-[#0B4F3A]" aria-hidden="true" /> Pilih Lomba Sumber
              </h3>
              <p class="text-xs text-[#475B53] mt-1 leading-relaxed">
                Salin peserta ke <strong>{{ selectedLomba?.nama }}</strong>.
              </p>
            </div>
            <button
              type="button"
              class="w-9 h-9 rounded-full bg-[#EBF2EE] text-[#475B53] flex items-center justify-center flex-shrink-0 hover:bg-[#D6E2DC]"
              aria-label="Tutup"
              @click="showCopyPicker = false"
            >
              <i class="fas fa-xmark" aria-hidden="true" />
            </button>
          </div>
          <div class="p-3 border-b border-[#D6E2DC] flex-shrink-0">
            <div class="relative">
              <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5A6E66] text-xs" aria-hidden="true" />
              <input
                v-model="copyPickerSearch"
                type="search"
                placeholder="Cari nama lomba sumber..."
                aria-label="Cari nama lomba sumber"
                class="input !rounded-full !py-2 !pl-9 !pr-9 text-xs"
              />
              <button
                v-if="copyPickerSearch"
                type="button"
                aria-label="Bersihkan pencarian"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-[#EBF2EE] text-[#5A6E66] flex items-center justify-center"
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
              class="w-full text-left p-3 border border-[#D6E2DC] rounded-xl hover:border-[#0B4F3A] hover:bg-[#E3F2EC]/50 transition-colors flex items-center gap-3"
              @click="pickSource(s)"
            >
              <div class="text-2xl flex-shrink-0" aria-hidden="true">{{ s.emoji }}</div>
              <div class="flex-1 min-w-0">
                <div class="text-sm font-semibold text-[#11221C] truncate">{{ s.nama }}</div>
                <div class="text-xs text-[#475B53] tabular-nums">{{ s.count }} peserta siap disalin</div>
              </div>
              <i class="fas fa-chevron-right text-[#5A6E66] text-xs flex-shrink-0" aria-hidden="true" />
            </button>
            <div v-if="filteredSourceLomba.length === 0" class="text-center py-10 text-[#475B53] text-xs">
              <i class="fas fa-search text-2xl text-[#B8CBC1] mb-2 block" aria-hidden="true" />
              <strong class="text-[#11221C]">Tidak ada lomba yang cocok</strong>
            </div>
          </div>
          <div class="p-3 border-t border-[#D6E2DC] text-xs text-[#475B53] text-center flex-shrink-0 bg-[#F5F8F6]">
            <i class="fas fa-circle-info mr-1 text-[#0B4F3A]" aria-hidden="true" /> Nama duplikat akan dilewati otomatis
          </div>
        </div>
      </div>
    </Teleport>
  </AdminShell>

  <!-- Branded off-screen printable card for PNG export (Zamrud Nusantara) -->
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
  border: 1px solid #D6E2DC;
  border-radius: 16px;
  overflow: hidden;
  width: 720px;
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
  color: #11221C;
}
.im-print-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 24px;
  background: linear-gradient(135deg, #0B4F3A 0%, #063325 100%);
  color: #FFFFFF;
}
.im-print-emoji { font-size: 34px; line-height: 1; flex-shrink: 0; }
.im-print-title { font-size: 22px; font-weight: 700; margin: 0; color: #FFFFFF; letter-spacing: -0.02em; }
.im-print-sub { font-size: 12px; color: #D1FAE5; margin-top: 3px; }
.im-print-body { padding: 20px 24px; font-size: 13px; }
.im-print-table { width: 100%; border-collapse: collapse; font-size: 12px; table-layout: fixed; }
.im-print-table thead { background: #EBF2EE; }
.im-print-th-no, .im-print-th-nama, .im-print-th-jk, .im-print-th-umur {
  padding: 9px 10px; text-align: left; font-weight: 700; color: #0B4F3A;
  font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;
  border-bottom: 1.5px solid #B4DCCB;
}
.im-print-th-no { width: 48px; }
.im-print-th-jk { width: 52px; }
.im-print-th-umur { width: 76px; }
.im-print-td-no, .im-print-td-nama, .im-print-td-jk, .im-print-td-umur {
  padding: 9px 10px; border-bottom: 1px solid #EBF2EE; font-variant-numeric: tabular-nums;
}
.im-print-td-no { color: #5A6E66; }
.im-print-td-nama { font-weight: 600; color: #11221C; word-break: break-word; }
.im-print-td-jk { font-weight: 600; color: #475B53; }
.im-print-td-umur { color: #475B53; }
.im-print-footer {
  margin: 18px 0 0; padding-top: 12px; border-top: 1px dashed #D6E2DC;
  font-size: 11px; color: #5A6E66; text-align: center;
}
</style>
