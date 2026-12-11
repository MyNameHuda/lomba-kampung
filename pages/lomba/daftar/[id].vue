<script setup lang="ts">
// Public registration form — Concept B Zamrud Nusantara Edition.
// Preserves all logic: dynamic step count, autoAge / button / field age modes,
// keyboard arrow navigation, gentle live validation, explicit gender choice,
// SPA unsaved guard, plus Concept B Live Boarding-Pass Preview.
import { KAT_ICON, DEFAULT_KAT_ICON } from "~/utils/constants";
import { formatAgeRange } from "~/utils/format";

const route = useRoute();
const id = computed(() => Number(route.params.id));

const { data, pending, error: fetchError, refresh } = await useFetch<{
  lomba: { id: number; nama: string; emoji: string };
  kategori: Array<{
    id: string;
    nama: string;
    icon: string;
    min: number;
    max: number;
    autoAge: boolean;
    inputMode: "button" | "field";
  }>;
}>(() => `/api/public/lomba/${id.value}/daftar-info`, {
  credentials: "include",
});

useHead(() => ({ title: `Daftar — ${data.value?.lomba?.nama || "Lomba Kampung"}` }));

const VIRTUAL_ANAK_ID = "_anak";
const NAMA_MIN = 2;
const NAMA_MAX = 60;
const AGE_COLS = 5;

const displayKats = computed(() => {
  const kats = data.value?.kategori ?? [];
  const anakL = kats.find((k) => k.id === "k_anak_l");
  const anakP = kats.find((k) => k.id === "k_anak_p");
  if (anakL && anakP) {
    const sample = anakL;
    return [
      ...kats.filter((k) => k.id !== "k_anak_l" && k.id !== "k_anak_p"),
      {
        id: VIRTUAL_ANAK_ID,
        nama: "Anak",
        icon: sample.icon,
        min: sample.min,
        max: sample.max,
        autoAge: sample.autoAge,
        inputMode: sample.inputMode,
      },
    ];
  }
  return kats;
});

const lomba = computed(() => data.value?.lomba);
const preselectedKat = displayKats.value[0] ?? null;
const selectedKategori = ref<string | null>(preselectedKat?.id ?? null);
const selectedUmur = ref<number | string | null>(preselectedKat?.autoAge ? preselectedKat.min : null);
const userPickedUmur = ref(false);
const umurTouched = ref(false);
const nama = ref("");
const jenisKelamin = ref<"L" | "P" | "">(preselectedKat?.id === "k_dewasa_p" ? "P" : "");
const jkTouched = ref(false);
const submitting = ref(false);
const submitSuccess = ref(false);
const error = ref("");
const errorBannerRef = ref<HTMLElement | null>(null);

const namaTouched = ref(false);
const namaInputRef = ref<HTMLInputElement | null>(null);
const ageGridRef = ref<HTMLDivElement | null>(null);
const ageFieldRef = ref<HTMLInputElement | null>(null);

const fetchErrorMessage = computed(() => {
  const e = fetchError.value as any;
  return (
    e?.data?.statusMessage ||
    e?.statusMessage ||
    "Pendaftaran untuk lomba ini tidak tersedia atau sudah ditutup."
  );
});

const introSubtitle = computed(() => {
  const names = displayKats.value.map((k) => k.nama);
  const katText = names.length > 0 ? `Kategori ${names.join(" · ")}` : "Terbuka untuk warga";
  return `${katText} · Gratis · Tanpa Login`;
});

const namaLen = computed(() => nama.value.trim().length);
const namaValid = computed(() => namaLen.value >= NAMA_MIN && namaLen.value <= NAMA_MAX);
const namaError = computed(() => {
  if (!namaTouched.value) return "";
  if (nama.value.trim().length === 0) return "Nama wajib diisi";
  if (namaLen.value < NAMA_MIN) return `Nama minimal ${NAMA_MIN} karakter`;
  if (namaLen.value > NAMA_MAX) return `Nama maksimal ${NAMA_MAX} karakter`;
  return "";
});
const namaHasError = computed(() => !!namaError.value);
const namaHasSuccess = computed(() => namaValid.value && namaLen.value >= NAMA_MIN);
const charCounterClass = computed(() => {
  if (namaLen.value > NAMA_MAX) return "is-bad";
  if (namaLen.value >= NAMA_MAX - 5) return "is-warn";
  return "is-ok";
});

const isUmurSet = computed(
  () => typeof selectedUmur.value === "number" && Number.isFinite(selectedUmur.value)
);

const selectedKat = computed(
  () => displayKats.value.find((k) => k.id === selectedKategori.value) || null
);
const ages = computed(() => {
  if (!selectedKat.value) return [];
  const arr: number[] = [];
  for (let i = selectedKat.value.min; i <= selectedKat.value.max; i++) arr.push(i);
  return arr;
});
const skipUmur = computed(() => selectedKat.value?.autoAge ?? false);
const useFieldInput = computed(
  () => !skipUmur.value && selectedKat.value?.inputMode === "field"
);

const umurRangeError = computed(() => {
  if (skipUmur.value || !isUmurSet.value) return "";
  const val = selectedUmur.value as number;
  if (useFieldInput.value && selectedKat.value) {
    if (val < selectedKat.value.min) return `Minimal ${selectedKat.value.min} tahun`;
    if (selectedKat.value.max < 999 && val > selectedKat.value.max) {
      return `Maksimal ${selectedKat.value.max} tahun`;
    }
  }
  return "";
});
const visibleUmurError = computed(() => {
  if (!umurRangeError.value) return "";
  if (umurTouched.value) return umurRangeError.value;
  if (
    selectedKat.value &&
    selectedKat.value.max < 999 &&
    isUmurSet.value &&
    (selectedUmur.value as number) > selectedKat.value.max
  ) {
    return umurRangeError.value;
  }
  return "";
});

const umurComplete = computed(
  () => skipUmur.value || (isUmurSet.value && !umurRangeError.value)
);
const identityComplete = computed(() => namaValid.value && jenisKelamin.value !== "");

const progressTotal = computed(() => (skipUmur.value ? 2 : 3));
const progressSteps = computed(() => {
  let done = 0;
  if (selectedKategori.value) done++;
  if (!skipUmur.value && umurComplete.value) done++;
  if (identityComplete.value) done++;
  return done;
});

const canSubmit = computed(
  () =>
    !submitting.value &&
    !!selectedKategori.value &&
    umurComplete.value &&
    identityComplete.value
);

const hasUnsavedChanges = computed(
  () => !submitSuccess.value && (nama.value.trim().length > 0 || userPickedUmur.value)
);

function beforeUnloadHandler(e: BeforeUnloadEvent) {
  if (hasUnsavedChanges.value && !submitting.value) {
    e.preventDefault();
    e.returnValue = "";
  }
}

onMounted(() => {
  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", beforeUnloadHandler);
  }
});
onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("beforeunload", beforeUnloadHandler);
  }
});

onBeforeRouteLeave(() => {
  if (hasUnsavedChanges.value && !submitting.value && typeof window !== "undefined") {
    return window.confirm("Data pendaftaran yang sudah diisi belum terkirim. Yakin ingin keluar?");
  }
  return true;
});

watch(
  displayKats,
  (curr) => {
    if (!selectedKategori.value || !curr.find((k) => k.id === selectedKategori.value)) {
      const first = curr[0] ?? null;
      selectedKategori.value = first?.id ?? null;
      selectedUmur.value = first?.autoAge ? first.min : null;
      if (first?.id === "k_dewasa_p") jenisKelamin.value = "P";
    }
  },
  { immediate: true }
);

function selectKategori(katId: string) {
  selectedKategori.value = katId;
  const kat = displayKats.value.find((k) => k.id === katId);
  if (kat) {
    selectedUmur.value = kat.autoAge ? kat.min : null;
    userPickedUmur.value = false;
    umurTouched.value = false;
    if (kat.id === "k_dewasa_p") {
      jenisKelamin.value = "P";
    }
  }
}

function selectUmur(a: number) {
  selectedUmur.value = a;
  userPickedUmur.value = true;
  umurTouched.value = true;
}

function onAgeGridKeydown(e: KeyboardEvent) {
  const cols = AGE_COLS;
  const list = ages.value;
  if (list.length === 0) return;
  const currentIdx = isUmurSet.value ? list.indexOf(selectedUmur.value as number) : -1;
  let nextIdx = currentIdx;

  if (e.key === "ArrowRight") nextIdx = currentIdx < 0 ? 0 : Math.min(currentIdx + 1, list.length - 1);
  else if (e.key === "ArrowLeft") nextIdx = currentIdx < 0 ? 0 : Math.max(currentIdx - 1, 0);
  else if (e.key === "ArrowDown") nextIdx = currentIdx < 0 ? 0 : Math.min(currentIdx + cols, list.length - 1);
  else if (e.key === "ArrowUp") nextIdx = currentIdx < 0 ? 0 : Math.max(currentIdx - cols, 0);
  else if (e.key === "Home") nextIdx = 0;
  else if (e.key === "End") nextIdx = list.length - 1;
  else return;

  e.preventDefault();
  const nextAge = list[nextIdx];
  if (nextAge !== undefined) {
    selectedUmur.value = nextAge;
    userPickedUmur.value = true;
    nextTick(() => {
      ageGridRef.value?.querySelector<HTMLButtonElement>(`button[data-age="${nextAge}"]`)?.focus();
    });
  }
}

function onGenderKeydown(e: KeyboardEvent) {
  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
    e.preventDefault();
    jenisKelamin.value = "P";
  } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
    e.preventDefault();
    jenisKelamin.value = "L";
  }
}

function scrollErrorIntoView() {
  nextTick(() => {
    errorBannerRef.value?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

async function submit() {
  if (submitting.value) return;
  namaTouched.value = true;
  umurTouched.value = true;
  jkTouched.value = true;
  error.value = "";

  if (!selectedKategori.value) {
    error.value = "Pilih kategori peserta terlebih dahulu";
    scrollErrorIntoView();
    return;
  }
  if (!skipUmur.value && !isUmurSet.value) {
    error.value = "Pilih atau isi umur peserta terlebih dahulu";
    ageFieldRef.value?.focus();
    scrollErrorIntoView();
    return;
  }
  if (!skipUmur.value && umurRangeError.value) {
    error.value = umurRangeError.value;
    ageFieldRef.value?.focus();
    scrollErrorIntoView();
    return;
  }
  if (!namaValid.value) {
    error.value = namaError.value || "Nama lengkap belum valid";
    namaInputRef.value?.focus();
    scrollErrorIntoView();
    return;
  }
  if (!jenisKelamin.value) {
    error.value = "Pilih jenis kelamin (Laki-laki atau Perempuan)";
    scrollErrorIntoView();
    return;
  }

  submitting.value = true;
  try {
    const realKategoriId =
      selectedKategori.value === VIRTUAL_ANAK_ID
        ? jenisKelamin.value === "L"
          ? "k_anak_l"
          : "k_anak_p"
        : selectedKategori.value!;
    const finalUmur = skipUmur.value
      ? (selectedKat.value?.min ?? 0)
      : (selectedUmur.value as number);
    const res = await $fetch<{ nomor: string }>("/api/pendaftar", {
      method: "POST",
      body: {
        nama: nama.value.trim(),
        jenisKelamin: jenisKelamin.value,
        kategoriId: realKategoriId,
        umur: finalUmur,
        lombaId: lomba.value!.id,
      },
    });
    submitSuccess.value = true;
    if (typeof window !== "undefined") {
      window.removeEventListener("beforeunload", beforeUnloadHandler);
    }
    await navigateTo(`/pendaftaran/sukses?nomor=${encodeURIComponent(res.nomor)}`);
  } catch (e: unknown) {
    const err = e as {
      data?: { statusMessage?: string; message?: string; data?: { issues?: Array<{ message: string }> } };
      statusMessage?: string;
      message?: string;
    };
    const zodIssue = err.data?.data?.issues?.[0]?.message;
    error.value =
      zodIssue ||
      err.data?.statusMessage ||
      err.statusMessage ||
      err.data?.message ||
      err.message ||
      "Gagal mengirim pendaftaran. Silakan coba lagi.";
    scrollErrorIntoView();
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="form-page">
    <!-- Crisp Top Bar -->
    <header class="form-header">
      <div class="header-content flex items-center justify-between gap-3">
        <NuxtLink
          :to="lomba ? `/lomba/${lomba.id}` : '/'"
          class="btn btn-secondary btn-sm no-underline flex-shrink-0"
          :aria-label="lomba ? 'Kembali ke detail lomba' : 'Kembali ke daftar lomba'"
        >
          <i class="fas fa-arrow-left text-[11px]" aria-hidden="true" />
          <span>Kembali</span>
        </NuxtLink>
        <div class="text-center min-w-0 flex-1">
          <h1 class="text-sm sm:text-base font-semibold text-[#11221C] leading-tight truncate">
            Formulir Pendaftaran Warga
          </h1>
          <div v-if="lomba" class="text-[11px] text-[#5A6E66] truncate">{{ lomba.nama }}</div>
        </div>
        <div
          v-if="lomba"
          class="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#E3F2EC] text-[#0B4F3A] tabular-nums flex-shrink-0"
          aria-live="polite"
        >
          {{ progressSteps }}/{{ progressTotal }} Langkah
        </div>
        <span v-else class="w-20 flex-shrink-0" aria-hidden="true" />
      </div>
    </header>

    <!-- Error State -->
    <main v-if="fetchError" class="form-body flex items-center justify-center">
      <div class="bg-white border border-[#F2C4B8] rounded-[24px] p-6 sm:p-8 text-center shadow-sm max-w-md w-full">
        <div class="w-14 h-14 rounded-2xl bg-[#FDF0EC] text-[#C8321A] flex items-center justify-center mx-auto mb-3 text-2xl" aria-hidden="true">
          <i class="fas fa-lock" />
        </div>
        <h2 class="text-lg font-semibold text-[#11221C] mb-1.5">Pendaftaran Tidak Tersedia</h2>
        <p class="text-sm text-[#475B53] mb-5 leading-relaxed">{{ fetchErrorMessage }}</p>
        <div class="flex flex-col sm:flex-row gap-2 justify-center">
          <NuxtLink to="/" class="btn btn-primary btn-sm no-underline">
            <i class="fas fa-house" aria-hidden="true" />
            <span>Kembali ke Daftar Lomba</span>
          </NuxtLink>
          <button type="button" class="btn btn-secondary btn-sm" :disabled="pending" @click="() => refresh()">
            <i class="fas fa-rotate-right" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      </div>
    </main>

    <!-- Skeleton Loading -->
    <main v-else-if="!lomba" class="form-body space-y-5">
      <div class="h-24 shimmer-box rounded-[20px]" />
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-8 space-y-4">
          <div class="h-44 shimmer-box rounded-[20px]" />
          <div class="h-40 shimmer-box rounded-[20px]" />
        </div>
        <div class="lg:col-span-4">
          <div class="h-64 shimmer-box rounded-[20px]" />
        </div>
      </div>
    </main>

    <!-- Active Registration Form -->
    <main v-else class="form-body space-y-5">
      <!-- Emerald Active Lomba Stepper Banner -->
      <section class="rounded-[24px] bg-[#0B4F3A] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-12 h-12 rounded-2xl bg-[#063325] border border-white/15 flex items-center justify-center text-2xl flex-shrink-0" aria-hidden="true">
            {{ lomba.emoji }}
          </div>
          <div class="min-w-0">
            <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F4B63D]">
              Cabang Lomba Dipilih
            </div>
            <div class="text-lg sm:text-xl font-semibold tracking-tight text-white truncate">
              {{ lomba.nama }}
            </div>
            <div class="text-xs text-[#D1FAE5] truncate">{{ introSubtitle }}</div>
          </div>
        </div>

        <!-- Inline Stepper Pills -->
        <div class="flex items-center gap-2 flex-wrap">
          <span
            class="px-3 py-1.5 rounded-full text-xs font-semibold"
            :class="selectedKategori ? 'bg-[#F4B63D] text-[#11221C]' : 'bg-[#063325] text-[#D1FAE5]'"
          >
            1. Kategori
          </span>
          <span
            v-if="!skipUmur"
            class="px-3 py-1.5 rounded-full text-xs font-semibold"
            :class="umurComplete ? 'bg-[#F4B63D] text-[#11221C]' : 'bg-[#063325] text-[#D1FAE5]'"
          >
            2. Usia
          </span>
          <span
            class="px-3 py-1.5 rounded-full text-xs font-semibold"
            :class="identityComplete ? 'bg-[#F4B63D] text-[#11221C]' : 'bg-[#063325] text-[#D1FAE5]'"
          >
            {{ skipUmur ? "2" : "3" }}. Identitas
          </span>
        </div>
      </section>

      <!-- Two-Column Workspace (Form Left + Live Boarding-Pass Preview Right) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Left Form Cards -->
        <div class="lg:col-span-8 space-y-5">
          <!-- STEP 1: Kategori -->
          <section class="bg-white border border-[#D6E2DC] rounded-[20px] p-5 sm:p-6 shadow-sm">
            <div :class="['step-badge', selectedKategori ? 'is-done' : '']">
              <i :class="['fas', selectedKategori ? 'fa-check' : 'fa-1']" aria-hidden="true" />
              <span>{{ selectedKategori ? "Langkah 1 · Selesai" : "Langkah 1 · Pilih Kategori" }}</span>
            </div>
            <h2 class="text-[15px] font-semibold text-[#11221C] mb-3.5">
              Pilih Kategori Peserta <span class="text-[#C8321A]">*</span>
            </h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                v-for="k in displayKats"
                :key="k.id"
                type="button"
                class="w-full px-4 py-3.5 border-2 rounded-2xl text-sm font-semibold text-left flex items-center gap-3 transition-all cursor-pointer"
                :class="
                  selectedKategori === k.id
                    ? 'bg-[#E3F2EC] border-[#0B4F3A] text-[#0B4F3A]'
                    : 'bg-white border-[#D6E2DC] text-[#11221C] hover:border-[#0B4F3A]/60'
                "
                :aria-pressed="selectedKategori === k.id"
                @click="selectKategori(k.id)"
              >
                <div
                  :class="[
                    'w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 transition-all',
                    selectedKategori === k.id ? 'bg-[#0B4F3A] text-white' : 'bg-[#EBF2EE] text-[#475B53]',
                  ]"
                  aria-hidden="true"
                >
                  {{ KAT_ICON[k.icon] || DEFAULT_KAT_ICON }}
                </div>
                <div class="flex-1 min-w-0">
                  <div class="font-semibold text-sm truncate">{{ k.nama }}</div>
                  <div :class="['text-xs font-normal mt-0.5', selectedKategori === k.id ? 'text-[#0B4F3A]' : 'text-[#5A6E66]']">
                    {{ k.autoAge ? `Usia ${k.min}+ th · otomatis` : `Usia ${formatAgeRange(k.min, k.max)}` }}
                  </div>
                </div>
                <div
                  :class="[
                    'w-5 h-5 rounded-full flex items-center justify-center text-[10px] flex-shrink-0',
                    selectedKategori === k.id ? 'bg-[#0B4F3A] text-white' : 'border border-[#D6E2DC] text-transparent',
                  ]"
                  aria-hidden="true"
                >
                  <i class="fas fa-check" />
                </div>
              </button>
            </div>
          </section>

          <!-- STEP 2: Umur (when not autoAge) -->
          <section v-if="!skipUmur" class="bg-white border border-[#D6E2DC] rounded-[20px] p-5 sm:p-6 shadow-sm">
            <div :class="['step-badge', umurComplete ? 'is-done' : selectedKategori ? '' : 'is-idle']">
              <i :class="['fas', umurComplete ? 'fa-check' : 'fa-2']" aria-hidden="true" />
              <span>{{ umurComplete ? "Langkah 2 · Selesai" : "Langkah 2 · Pilih Umur" }}</span>
            </div>

            <label :for="useFieldInput ? 'umur-field' : undefined" class="block text-[15px] font-semibold text-[#11221C] mb-3.5">
              Pilih Umur Peserta (Tahun) <span class="text-[#C8321A]">*</span>
            </label>

            <div v-if="useFieldInput">
              <input
                id="umur-field"
                ref="ageFieldRef"
                v-model.number="selectedUmur"
                type="number"
                inputmode="numeric"
                :min="selectedKat?.min"
                :max="selectedKat && selectedKat.max < 999 ? selectedKat.max : undefined"
                :placeholder="selectedKat ? `Contoh: ${selectedKat.min}` : 'Masukkan umur'"
                :aria-invalid="!!visibleUmurError"
                :aria-describedby="visibleUmurError ? 'umur-hint' : 'umur-help'"
                class="input text-center text-lg font-semibold"
                :class="visibleUmurError ? 'input-error' : umurComplete ? 'input-success' : ''"
                @input="userPickedUmur = true"
                @blur="umurTouched = true"
                @keydown.enter="canSubmit && submit()"
              />
              <div v-if="visibleUmurError" id="umur-hint" class="field-hint is-error mt-1.5">
                <i class="fas fa-triangle-exclamation" aria-hidden="true" /> {{ visibleUmurError }}
              </div>
              <div v-else-if="selectedKat" id="umur-help" class="text-xs text-[#5A6E66] text-center mt-2">
                Rentang usia <strong>{{ formatAgeRange(selectedKat.min, selectedKat.max) }}</strong> untuk kategori <strong>{{ selectedKat.nama }}</strong>
              </div>
            </div>

            <template v-else>
              <div
                ref="ageGridRef"
                class="grid grid-cols-5 sm:grid-cols-7 gap-2"
                role="radiogroup"
                aria-label="Pilih umur peserta"
                @keydown="onAgeGridKeydown"
              >
                <button
                  v-for="(a, idx) in ages"
                  :key="a"
                  :data-age="a"
                  type="button"
                  role="radio"
                  :aria-checked="selectedUmur === a"
                  :tabindex="selectedUmur === a || (!isUmurSet && idx === 0) ? 0 : -1"
                  class="py-2.5 border rounded-xl text-sm font-semibold text-center min-h-[44px] transition-all cursor-pointer tabular-nums"
                  :class="
                    selectedUmur === a
                      ? 'bg-[#C8321A] border-[#C8321A] text-white shadow-sm'
                      : 'bg-white border-[#D6E2DC] text-[#11221C] hover:border-[#0B4F3A]'
                  "
                  @click="selectUmur(a)"
                >
                  {{ a }}
                </button>
              </div>
              <div v-if="selectedKat" class="text-xs text-[#5A6E66] mt-3">
                Kategori <strong>{{ selectedKat.nama }}</strong> ({{ formatAgeRange(selectedKat.min, selectedKat.max) }})
              </div>
            </template>
          </section>

          <div v-else-if="selectedKat" class="notice notice-info">
            <i class="fas fa-circle-info" aria-hidden="true" />
            <div class="text-xs sm:text-sm">
              <strong>Kategori {{ selectedKat.nama }}:</strong> tidak perlu memilih umur — otomatis tercatat {{ selectedKat.min }}+ tahun.
            </div>
          </div>

          <!-- STEP 3: Identitas -->
          <section class="bg-white border border-[#D6E2DC] rounded-[20px] p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <div :class="['step-badge', identityComplete ? 'is-done' : umurComplete ? '' : 'is-idle']">
                <i :class="['fas', identityComplete ? 'fa-check' : skipUmur ? 'fa-2' : 'fa-3']" aria-hidden="true" />
                <span>{{ identityComplete ? `Langkah ${skipUmur ? 2 : 3} · Selesai` : `Langkah ${skipUmur ? 2 : 3} · Isi Identitas` }}</span>
              </div>
              <h2 class="text-[15px] font-semibold text-[#11221C]">Identitas Peserta</h2>
            </div>

            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <label class="label !mb-0" for="nama">
                  Nama Lengkap <span class="text-[#C8321A]">*</span>
                </label>
                <span class="char-counter" :class="charCounterClass">{{ namaLen }} / {{ NAMA_MAX }}</span>
              </div>
              <div :class="['input-with-icon', { 'has-success': namaHasSuccess, 'has-error': namaHasError }]">
                <input
                  id="nama"
                  ref="namaInputRef"
                  v-model="nama"
                  type="text"
                  placeholder="Contoh: Fajar Nugroho"
                  class="input"
                  :class="{ 'input-error': namaHasError, 'input-success': namaHasSuccess }"
                  :maxlength="NAMA_MAX + 10"
                  autocomplete="name"
                  autocapitalize="words"
                  spellcheck="false"
                  :aria-invalid="namaHasError"
                  :aria-describedby="namaHasError ? 'nama-hint' : 'nama-helper'"
                  @blur="namaTouched = true"
                  @input="(namaValid || namaLen > NAMA_MAX) && (namaTouched = true)"
                  @keydown.enter="canSubmit && submit()"
                />
                <div
                  :class="['input-icon', namaHasError ? 'is-error' : namaHasSuccess ? 'is-success' : 'is-hidden']"
                  aria-hidden="true"
                >
                  <i :class="['fas', namaHasError ? 'fa-circle-exclamation' : 'fa-circle-check']" />
                </div>
              </div>
              <div
                :id="namaHasError ? 'nama-hint' : 'nama-helper'"
                :class="['field-hint', namaHasError ? 'is-error' : namaHasSuccess ? 'is-success' : '']"
              >
                <template v-if="namaHasError">
                  <i class="fas fa-triangle-exclamation" aria-hidden="true" />
                  <span>{{ namaError }}</span>
                </template>
                <template v-else-if="namaHasSuccess">
                  <i class="fas fa-check" aria-hidden="true" />
                  <span>Nama valid</span>
                </template>
                <template v-else>
                  <span>Tulis nama lengkap sesuai KTP / Kartu Keluarga</span>
                </template>
              </div>
            </div>

            <div>
              <span id="jk-label" class="label">Jenis Kelamin <span class="text-[#C8321A]">*</span></span>
              <div
                class="radio-group"
                role="radiogroup"
                aria-labelledby="jk-label"
                @keydown="onGenderKeydown"
              >
                <button
                  type="button"
                  :class="['radio-option', jenisKelamin === 'L' ? 'active' : '']"
                  role="radio"
                  :aria-checked="jenisKelamin === 'L'"
                  @click="jenisKelamin = 'L'; jkTouched = true"
                >
                  <i class="fas fa-mars" aria-hidden="true" />
                  <span>Laki-laki</span>
                </button>
                <button
                  type="button"
                  :class="['radio-option', jenisKelamin === 'P' ? 'active' : '']"
                  role="radio"
                  :aria-checked="jenisKelamin === 'P'"
                  @click="jenisKelamin = 'P'; jkTouched = true"
                >
                  <i class="fas fa-venus" aria-hidden="true" />
                  <span>Perempuan</span>
                </button>
              </div>
              <div v-if="jkTouched && !jenisKelamin" class="field-hint is-error">
                <i class="fas fa-triangle-exclamation" aria-hidden="true" />
                <span>Pilih salah satu jenis kelamin</span>
              </div>
            </div>
          </section>

          <div v-if="error" ref="errorBannerRef" class="notice notice-error" role="alert">
            <i class="fas fa-triangle-exclamation" aria-hidden="true" />
            <div>{{ error }}</div>
          </div>

          <!-- Mobile Compact Live Preview Strip -->
          <div class="lg:hidden bg-white border border-[#D6E2DC] rounded-2xl p-4 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F3A]">
                Pratinjau Kartu Peserta
              </div>
              <div class="text-sm font-semibold text-[#11221C] truncate mt-0.5">
                {{ nama.trim() || "Nama peserta..." }}
              </div>
              <div class="text-xs text-[#5A6E66] truncate">
                {{ lomba.nama }} · {{ selectedKat?.nama || "—" }}
                <span v-if="skipUmur"> · {{ selectedKat?.min }}+ th</span>
                <span v-else-if="isUmurSet"> · {{ selectedUmur }} th</span>
              </div>
            </div>
            <span
              class="status-badge flex-shrink-0"
              :class="canSubmit ? 'status-approved' : 'status-pending'"
            >
              {{ canSubmit ? "Siap Kirim" : `${progressSteps}/${progressTotal}` }}
            </span>
          </div>

          <!-- Primary Submit CTA (visible on mobile & desktop) -->
          <button
            type="button"
            :disabled="submitting"
            class="btn btn-primary btn-block py-3.5 lg:hidden"
            :class="canSubmit && !submitting ? '' : 'opacity-80'"
            @click="submit"
          >
            <i class="fas" :class="submitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'" aria-hidden="true" />
            <span>{{ submitting ? "Mengirim pendaftaran..." : "Kirim Pendaftaran Sekarang" }}</span>
          </button>
        </div>

        <!-- Right Sticky Live Boarding-Pass Preview (Desktop) -->
        <aside class="hidden lg:block lg:col-span-4 sticky top-20">
          <div class="bg-white border border-[#D6E2DC] rounded-[20px] overflow-hidden shadow-sm">
            <div class="bg-[#0B4F3A] text-white px-5 py-4 flex items-center justify-between gap-2">
              <div>
                <div class="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#F4B63D]">
                  Pratinjau Kartu Peserta
                </div>
                <div class="text-sm font-semibold mt-0.5 truncate">{{ lomba.nama }}</div>
              </div>
              <span
                class="px-2.5 py-1 rounded-full text-[11px] font-semibold flex-shrink-0"
                :class="canSubmit ? 'bg-[#F4B63D] text-[#11221C]' : 'bg-[#063325] text-[#D1FAE5]'"
              >
                {{ canSubmit ? "Siap Kirim" : `${progressSteps}/${progressTotal}` }}
              </span>
            </div>

            <div class="p-5 space-y-4">
              <div>
                <div class="text-[11px] font-semibold uppercase tracking-wider text-[#5A6E66]">
                  Nama Peserta
                </div>
                <div class="text-xl font-semibold tracking-tight text-[#11221C] mt-0.5 break-words">
                  {{ nama.trim() || "Belum diisi" }}
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3 pt-3 border-t border-dashed border-[#D6E2DC] text-xs">
                <div>
                  <div class="text-[#5A6E66]">Kategori</div>
                  <div class="font-semibold text-[#11221C] mt-0.5">{{ selectedKat?.nama || "—" }}</div>
                </div>
                <div>
                  <div class="text-[#5A6E66]">Usia</div>
                  <div class="font-semibold text-[#11221C] mt-0.5">
                    <template v-if="skipUmur">{{ selectedKat?.min }}+ tahun</template>
                    <template v-else-if="isUmurSet">{{ selectedUmur }} tahun</template>
                    <template v-else>—</template>
                  </div>
                </div>
                <div>
                  <div class="text-[#5A6E66]">Jenis Kelamin</div>
                  <div class="font-semibold text-[#11221C] mt-0.5">
                    {{ jenisKelamin === "L" ? "Laki-laki" : jenisKelamin === "P" ? "Perempuan" : "—" }}
                  </div>
                </div>
                <div>
                  <div class="text-[#5A6E66]">Biaya</div>
                  <div class="font-semibold text-[#0B4F3A] mt-0.5">Gratis</div>
                </div>
              </div>

              <button
                type="button"
                :disabled="submitting"
                class="btn btn-primary btn-block py-3"
                :class="canSubmit && !submitting ? '' : 'opacity-80'"
                @click="submit"
              >
                <i class="fas" :class="submitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'" aria-hidden="true" />
                <span>{{ submitting ? "Mengirim..." : "Kirim Pendaftaran Sekarang" }}</span>
              </button>

              <p class="text-[11px] text-[#5A6E66] text-center leading-relaxed m-0">
                Kartu peserta digital + nomor registrasi langsung terbit otomatis setelah dikirim.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </main>

    <!-- Sticky Submit Bar (Mobile) -->
    <Teleport to="body">
      <Transition name="slide-up">
        <div v-if="canSubmit && !submitting" class="form-progress md:hidden">
          <div class="flex items-center gap-3 max-w-[600px] mx-auto">
            <div class="flex-1 min-w-0">
              <div class="text-[11px] text-[#0B4F3A] font-semibold flex items-center gap-1">
                <i class="fas fa-circle-check text-[10px]" aria-hidden="true" /> Siap dikirim
              </div>
              <div class="text-sm font-semibold text-[#11221C] truncate">
                {{ nama.trim() }}
                <span class="text-[#5A6E66] font-normal">·</span>
                {{ jenisKelamin === "L" ? "L" : "P" }}, {{ skipUmur ? selectedKat?.nama : `${selectedUmur} th` }}
              </div>
            </div>
            <button
              type="button"
              class="btn btn-primary btn-sm !px-5 flex-shrink-0"
              :disabled="submitting"
              @click="submit"
            >
              <span>Kirim</span>
              <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.24s ease-out;
}
.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}
@media (prefers-reduced-motion: reduce) {
  .slide-up-enter-active,
  .slide-up-leave-active {
    transition: none;
  }
}
</style>
