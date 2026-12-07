<script setup lang="ts">
// Public registration form — sticky header across all states, shimmer skeleton,
// accurate dynamic step count, gentle validation, explicit gender choice, and SPA unsaved guard.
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
// Auto-default "P" only for Ibu-Ibu; otherwise require conscious selection so sticky
// mobile submit never sends accidental "L" before the user sees Jenis Kelamin.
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
// Only display field-mode error after blur or once user enters a value outside max,
// preventing premature red flash while typing "1" on the way to "15".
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
    <!-- Persistent Sticky Header across Loading, Error, and Active Form -->
    <header class="form-header">
      <div class="header-content">
        <NuxtLink
          :to="lomba ? `/lomba/${lomba.id}` : '/'"
          class="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center flex-shrink-0 transition-colors"
          :aria-label="lomba ? 'Kembali ke detail lomba' : 'Kembali ke daftar lomba'"
        >
          <i class="fas fa-arrow-left" aria-hidden="true" />
        </NuxtLink>
        <div class="min-w-0 flex-1">
          <h1 class="text-base font-extrabold text-white leading-tight truncate">Form Pendaftaran</h1>
          <div v-if="lomba" class="text-[11px] text-white/85 font-semibold truncate">{{ lomba.nama }}</div>
        </div>
        <div
          v-if="lomba"
          class="ml-auto text-xs font-extrabold font-mono bg-white/20 border border-white/25 px-2.5 py-1 rounded-full flex-shrink-0"
          aria-live="polite"
        >
          {{ progressSteps }}/{{ progressTotal }}
        </div>
      </div>
    </header>

    <!-- Error State (with real server reason + escape link) -->
    <main v-if="fetchError" class="form-body flex items-center justify-center">
      <div class="bg-white border border-red-200 rounded-2xl p-6 sm:p-8 text-center shadow-sm max-w-md w-full">
        <div class="w-14 h-14 rounded-2xl bg-red-50 text-primary flex items-center justify-center mx-auto mb-3 text-2xl" aria-hidden="true">
          <i class="fas fa-lock" />
        </div>
        <h2 class="text-lg font-extrabold text-[#111827] mb-1.5">Pendaftaran Tidak Tersedia</h2>
        <p class="text-sm text-[#4B5563] mb-5 leading-relaxed">{{ fetchErrorMessage }}</p>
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

    <!-- Shimmer Skeleton Loading State -->
    <main v-else-if="!lomba" class="form-body space-y-5">
      <div class="bg-white border border-[#E6E9EF] rounded-2xl p-5 flex flex-col items-center gap-2.5">
        <div class="w-12 h-12 shimmer-box rounded-xl" />
        <div class="h-5 w-44 shimmer-box" />
        <div class="h-3.5 w-60 shimmer-box" />
      </div>
      <div class="bg-white border border-[#E6E9EF] rounded-2xl p-5 space-y-3">
        <div class="h-5 w-36 shimmer-box rounded-full" />
        <div class="h-16 w-full shimmer-box rounded-xl" />
        <div class="h-16 w-full shimmer-box rounded-xl" />
      </div>
      <div class="bg-white border border-[#E6E9EF] rounded-2xl p-5 space-y-3">
        <div class="h-5 w-32 shimmer-box rounded-full" />
        <div class="grid grid-cols-5 gap-2">
          <div v-for="n in 5" :key="n" class="h-11 shimmer-box rounded-lg" />
        </div>
      </div>
    </main>

    <!-- Active Form -->
    <main v-else class="form-body space-y-5">
      <!-- Lomba Intro Card -->
      <div class="form-intro !mb-0">
        <div class="text-4xl mb-1.5" aria-hidden="true">{{ lomba.emoji }}</div>
        <strong>{{ lomba.nama }}</strong>
        <div class="mt-1 text-xs text-[#4B5563] font-medium">{{ introSubtitle }}</div>
      </div>

      <!-- Stepper -->
      <div class="stepper !mb-0" aria-label="Tahapan pendaftaran">
        <div :class="['stepper-item', selectedKategori ? 'completed' : 'active']">
          <div class="stepper-circle">{{ selectedKategori ? "✓" : "1" }}</div>
          <div class="stepper-label">Kategori</div>
        </div>
        <div v-if="!skipUmur" :class="['stepper-item', umurComplete ? 'completed' : selectedKategori ? 'active' : '']">
          <div class="stepper-circle">{{ umurComplete ? "✓" : "2" }}</div>
          <div class="stepper-label">Umur</div>
        </div>
        <div :class="['stepper-item', identityComplete ? 'completed' : umurComplete ? 'active' : '']">
          <div class="stepper-circle">{{ identityComplete ? "✓" : skipUmur ? "2" : "3" }}</div>
          <div class="stepper-label">Identitas</div>
        </div>
      </div>

      <!-- STEP 1: Kategori -->
      <section class="bg-white border border-[#E6E9EF] rounded-2xl p-4 sm:p-5 shadow-sm">
        <div :class="['step-badge', selectedKategori ? 'is-done' : '']">
          <i :class="['fas', selectedKategori ? 'fa-check' : 'fa-1']" aria-hidden="true" />
          <span>{{ selectedKategori ? "Langkah 1 · Selesai" : "Langkah 1 · Pilih Kategori" }}</span>
        </div>
        <h2 class="text-sm font-extrabold text-[#111827] mb-3">
          Kategori Peserta <span class="text-primary">*</span>
        </h2>
        <div class="flex flex-col gap-2.5">
          <button
            v-for="k in displayKats"
            :key="k.id"
            type="button"
            class="w-full px-4 py-3 border-2 rounded-xl text-sm font-bold text-left flex items-center gap-3 transition-all cursor-pointer"
            :class="
              selectedKategori === k.id
                ? 'bg-[#FFF5F5] border-primary text-[#9D1010] shadow-sm'
                : 'bg-white border-[#E5E7EB] text-[#111827] hover:border-primary/50'
            "
            :aria-pressed="selectedKategori === k.id"
            @click="selectKategori(k.id)"
          >
            <div
              :class="[
                'w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 transition-all',
                selectedKategori === k.id ? 'bg-primary text-white shadow-sm' : 'bg-[#F3F4F6] text-[#4B5563]',
              ]"
              aria-hidden="true"
            >
              {{ KAT_ICON[k.icon] || DEFAULT_KAT_ICON }}
            </div>
            <div class="flex-1 min-w-0">
              <div class="font-extrabold text-sm">{{ k.nama }}</div>
              <div :class="['text-xs font-medium mt-0.5', selectedKategori === k.id ? 'text-[#9D1010]' : 'text-[#4B5563]']">
                {{ k.autoAge ? `Usia ${k.min}+ tahun · otomatis` : `Usia ${formatAgeRange(k.min, k.max)}` }}
              </div>
            </div>
            <div
              :class="[
                'w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0 transition-all',
                selectedKategori === k.id ? 'bg-primary text-white' : 'border-2 border-[#CBD5E1] text-transparent',
              ]"
              aria-hidden="true"
            >
              <i class="fas fa-check" />
            </div>
          </button>
        </div>
      </section>

      <!-- STEP 2: Umur (when not autoAge) -->
      <section v-if="!skipUmur" class="bg-white border border-[#E6E9EF] rounded-2xl p-4 sm:p-5 shadow-sm">
        <div :class="['step-badge', umurComplete ? 'is-done' : selectedKategori ? '' : 'is-idle']">
          <i :class="['fas', umurComplete ? 'fa-check' : 'fa-2']" aria-hidden="true" />
          <span>{{ umurComplete ? "Langkah 2 · Selesai" : "Langkah 2 · Pilih Umur" }}</span>
        </div>

        <label :for="useFieldInput ? 'umur-field' : undefined" class="block text-sm font-extrabold text-[#111827] mb-3">
          Umur Peserta <span class="text-primary">*</span>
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
            class="input text-center text-lg font-extrabold"
            :class="visibleUmurError ? 'input-error' : umurComplete ? 'input-success' : ''"
            @input="userPickedUmur = true"
            @blur="umurTouched = true"
            @keydown.enter="canSubmit && submit()"
          />
          <div v-if="visibleUmurError" id="umur-hint" class="field-hint is-error mt-1.5">
            <i class="fas fa-triangle-exclamation" aria-hidden="true" /> {{ visibleUmurError }}
          </div>
          <div v-else-if="selectedKat" id="umur-help" class="text-xs text-[#4B5563] text-center mt-2">
            Rentang usia <strong>{{ formatAgeRange(selectedKat.min, selectedKat.max) }}</strong> untuk kategori <strong>{{ selectedKat.nama }}</strong>
          </div>
        </div>

        <template v-else>
          <div
            ref="ageGridRef"
            class="grid grid-cols-5 gap-2"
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
              class="py-2.5 border-2 rounded-[10px] text-sm font-extrabold text-center min-h-[44px] transition-all cursor-pointer tabular-nums"
              :class="
                selectedUmur === a
                  ? 'bg-primary border-primary text-white shadow-sm'
                  : 'bg-white border-[#D8DDE6] text-[#111827] hover:border-primary'
              "
              @click="selectUmur(a)"
            >
              {{ a }}
            </button>
          </div>
          <div v-if="selectedKat" class="text-xs text-[#4B5563] text-center mt-2.5">
            Pilih usia peserta untuk kategori <strong>{{ selectedKat.nama }}</strong> ({{ formatAgeRange(selectedKat.min, selectedKat.max) }})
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
      <section class="bg-white border border-[#E6E9EF] rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div>
          <div :class="['step-badge', identityComplete ? 'is-done' : umurComplete ? '' : 'is-idle']">
            <i :class="['fas', identityComplete ? 'fa-check' : skipUmur ? 'fa-2' : 'fa-3']" aria-hidden="true" />
            <span>{{ identityComplete ? `Langkah ${skipUmur ? 2 : 3} · Selesai` : `Langkah ${skipUmur ? 2 : 3} · Isi Identitas` }}</span>
          </div>
          <h2 class="text-sm font-extrabold text-[#111827]">Data Peserta</h2>
        </div>

        <div>
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <label class="label !mb-0" for="nama">
              Nama Lengkap <span class="text-primary">*</span>
            </label>
            <span class="char-counter" :class="charCounterClass">{{ namaLen }} / {{ NAMA_MAX }}</span>
          </div>
          <div :class="['input-with-icon', { 'has-success': namaHasSuccess, 'has-error': namaHasError }]">
            <input
              id="nama"
              ref="namaInputRef"
              v-model="nama"
              type="text"
              placeholder="Contoh: Budi Santoso"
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
          <span id="jk-label" class="label">Jenis Kelamin <span class="text-primary">*</span></span>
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

      <!-- Submit button (stays interactive when fields incomplete so clicking reveals exact missing field) -->
      <button
        type="button"
        :disabled="submitting"
        class="btn btn-primary btn-block"
        :class="canSubmit && !submitting ? '' : 'opacity-80'"
        @click="submit"
      >
        <i class="fas" :class="submitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'" aria-hidden="true" />
        <span>{{ submitting ? "Mengirim pendaftaran..." : "Kirim Pendaftaran" }}</span>
      </button>
    </main>

    <!-- Sticky submit bar (mobile) — only shows after user consciously selects kategori, umur, nama, AND jenis kelamin -->
    <Teleport to="body">
      <Transition name="slide-up">
        <div v-if="canSubmit && !submitting" class="form-progress md:hidden">
          <div class="flex items-center gap-3 max-w-[600px] mx-auto">
            <div class="flex-1 min-w-0">
              <div class="text-[11px] text-[#15803D] font-bold flex items-center gap-1">
                <i class="fas fa-circle-check text-[10px]" aria-hidden="true" /> Siap dikirim
              </div>
              <div class="text-sm font-extrabold text-[#111827] truncate">
                {{ nama.trim() }}
                <span class="text-[#6B7280] font-normal">·</span>
                {{ jenisKelamin === "L" ? "L" : "P" }}, {{ skipUmur ? selectedKat?.nama : `${selectedUmur} th` }}
              </div>
            </div>
            <button
              type="button"
              class="btn btn-primary !py-2.5 !px-4 !text-xs flex-shrink-0"
              :disabled="submitting"
              @click="submit"
            >
              <i class="fas fa-paper-plane" aria-hidden="true" />
              <span>Kirim</span>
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
