<script setup lang="ts">
// Admin Juara Picker — per-kategori stage tabs (Kualifikasi → Semi Final → Final),
// live participant search, Final podium summary, clear readiness checklist, and PNG export.
import AdminShell from "~/components/AdminShell.vue";
import { useNotify } from "~/composables/useNotify";
import { useExportPng } from "~/composables/useExportPng";
import { formatTanggalCetak, getInitials } from "~/utils/format";
import { hexToRgba, pickReadableText } from "~/utils/color";

const route = useRoute();
const lombaId = computed(() => Number(route.params.id));

const { data, pending, error, refresh } = await useFetch<any>(
  () => `/api/admin/lomba/${lombaId.value}/juara-page`,
  { credentials: "include" }
);

useHead(() => ({
  title: data.value?.lomba ? `Juara ${data.value.lomba.nama} — Admin` : "Juara — Admin",
}));

const state = ref<any>(data.value);
const busy = ref<number | null>(null);
const busyAction = ref<string | null>(null);
const activeTab = ref<string | null>(data.value?.sections?.[0]?.kategoriId ?? null);
const search = ref("");

watch(data, (curr) => {
  if (curr) {
    state.value = curr;
    if (!activeTab.value && curr.sections?.[0]) activeTab.value = curr.sections[0].kategoriId;
  }
});

watch(activeTab, () => {
  search.value = "";
});

const notify = useNotify();
const isLocked = computed(() => state.value?.lomba?.status === "selesai");

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  aktif: { label: "Aktif", cls: "status-approved" },
  selesai: { label: "Selesai", cls: "status-hadir" },
  draft: { label: "Draft", cls: "status-pending" },
};

const currentSection = computed(() => {
  if (!state.value) return null;
  return (
    state.value.sections.find((s: any) => s.kategoriId === activeTab.value) ||
    state.value.sections[0]
  );
});

const faseEnabled = computed(() => state.value?.lomba?.faseEnabled);

function sectionIsReady(sec: any): boolean {
  const hasJu1 = sec.pendaftar.some((p: any) => p.juaraRank === 1);
  const hasJu2 = sec.pendaftar.some((p: any) => p.juaraRank === 2);
  return hasJu1 && hasJu2;
}

const missingReadinessNames = computed<string[]>(() => {
  const sections = state.value?.sections;
  if (!Array.isArray(sections)) return [];
  return sections.filter((s: any) => !sectionIsReady(s)).map((s: any) => s.kategoriNama);
});

const liveAllReady = computed(() => {
  const sections = state.value?.sections;
  if (!Array.isArray(sections) || sections.length === 0) return false;
  return missingReadinessNames.value.length === 0;
});

const liveKualStatus = computed(() => {
  if (!currentSection.value) return { lolos: 0, gugur: 0, pending: 0, total: 0, readyToTutup: false };
  let lolos = 0, gugur = 0, pending = 0;
  for (const p of currentSection.value.pendaftar) {
    if (p.isFinalist === 1) lolos++;
    else if (p.isFinalist === 0) gugur++;
    else pending++;
  }
  const total = currentSection.value.pendaftar.length;
  return { lolos, gugur, pending, total, readyToTutup: total > 0 && pending === 0 };
});

const liveSemiStatus = computed(() => {
  if (!currentSection.value) return { lolos: 0, gugur: 0, pending: 0, total: 0, readyToTutup: false };
  let lolos = 0, gugur = 0, pending = 0, total = 0;
  for (const p of currentSection.value.pendaftar) {
    if (p.isFinalist !== 1) continue;
    total++;
    if (p.isSemiFinalist === 1) lolos++;
    else if (p.isSemiFinalist === 0) gugur++;
    else pending++;
  }
  return { lolos, gugur, pending, total, readyToTutup: total > 0 && pending === 0 };
});

function matchesSearch(p: any): boolean {
  const q = search.value.trim().toLowerCase();
  if (!q) return true;
  return (p.nama || "").toLowerCase().includes(q) || (p.nomor || "").toLowerCase().includes(q);
}

const kualGroups = computed(() => {
  if (!currentSection.value) return [];
  const p = currentSection.value.pendaftar.filter(matchesSearch);
  return [
    { key: "pending", label: "Belum Ditentukan", icon: "fa-hourglass-half", color: "#4B5563", border: hexToRgba("#6B7280", 0.3), bg: hexToRgba("#6B7280", 0.04), headerBg: hexToRgba("#6B7280", 0.1), items: p.filter((x: any) => x.isFinalist === null) },
    { key: "lolos", label: "Lolos Kualifikasi", icon: "fa-circle-check", color: "#15803D", border: hexToRgba("#15803D", 0.3), bg: hexToRgba("#15803D", 0.04), headerBg: hexToRgba("#15803D", 0.1), items: p.filter((x: any) => x.isFinalist === 1) },
    { key: "gugur", label: "Gugur", icon: "fa-circle-xmark", color: "#991B1B", border: hexToRgba("#991B1B", 0.3), bg: hexToRgba("#991B1B", 0.04), headerBg: hexToRgba("#991B1B", 0.1), items: p.filter((x: any) => x.isFinalist === 0) },
  ];
});

const semiGroups = computed(() => {
  if (!currentSection.value) return [];
  const p = currentSection.value.pendaftar.filter((x: any) => x.isFinalist === 1 && matchesSearch(x));
  return [
    { key: "pending", label: "Belum Ditentukan", icon: "fa-hourglass-half", color: "#4B5563", border: hexToRgba("#6B7280", 0.3), bg: hexToRgba("#6B7280", 0.04), headerBg: hexToRgba("#6B7280", 0.1), items: p.filter((x: any) => x.isSemiFinalist === null) },
    { key: "lolos", label: "Lolos ke Final", icon: "fa-circle-check", color: "#15803D", border: hexToRgba("#15803D", 0.3), bg: hexToRgba("#15803D", 0.04), headerBg: hexToRgba("#15803D", 0.1), items: p.filter((x: any) => x.isSemiFinalist === 1) },
    { key: "gugur", label: "Gugur di Semi Final", icon: "fa-circle-xmark", color: "#991B1B", border: hexToRgba("#991B1B", 0.3), bg: hexToRgba("#991B1B", 0.04), headerBg: hexToRgba("#991B1B", 0.1), items: p.filter((x: any) => x.isSemiFinalist === 0) },
  ];
});

const finalGroups = computed(() => {
  if (!currentSection.value) return [];
  const is3Fase = !!faseEnabled.value;
  const gateKey = is3Fase ? "isSemiFinalist" : "isFinalist";
  const gugurLabel = is3Fase ? "Gugur di Semi Final" : "Gugur di Kualifikasi";
  const all = currentSection.value.pendaftar.filter(matchesSearch);
  return [
    { key: "eligible", label: "Kandidat Juara (Final)", icon: "fa-trophy", color: "#B45309", border: hexToRgba("#B45309", 0.32), bg: hexToRgba("#B45309", 0.04), headerBg: hexToRgba("#B45309", 0.1), items: all.filter((x: any) => x[gateKey] === 1) },
    { key: "gugur", label: gugurLabel, icon: "fa-circle-xmark", color: "#991B1B", border: hexToRgba("#991B1B", 0.28), bg: hexToRgba("#991B1B", 0.03), headerBg: hexToRgba("#991B1B", 0.08), items: all.filter((x: any) => x[gateKey] === 0) },
  ];
});

// Quick podium preview in Final phase
const currentPodium = computed(() => {
  if (!currentSection.value) return { 1: null, 2: null, 3: null } as Record<1 | 2 | 3, any>;
  const list = currentSection.value.pendaftar;
  return {
    1: list.find((p: any) => p.juaraRank === 1) || null,
    2: list.find((p: any) => p.juaraRank === 2) || null,
    3: list.find((p: any) => p.juaraRank === 3) || null,
  };
});

function getPhase(sec: any): "kual" | "semi" | "final" {
  if (faseEnabled.value) {
    if (sec.semiTutupAt) return "final";
    if (sec.tutupAt) return "semi";
    return "kual";
  }
  return sec.tutupAt ? "final" : "kual";
}

const currentPhaseHasItems = computed(() => {
  if (!currentSection.value) return false;
  const phase = getPhase(currentSection.value);
  const groups = phase === "kual" ? kualGroups.value : phase === "semi" ? semiGroups.value : finalGroups.value;
  return groups.some((g) => g.items.length > 0);
});

async function setFinalistStatus(pid: number, status: 0 | 1 | null) {
  busy.value = pid;
  const before = JSON.parse(JSON.stringify(state.value));
  state.value = {
    ...state.value,
    sections: state.value.sections.map((sec: any) => ({
      ...sec,
      pendaftar: sec.pendaftar.map((p: any) =>
        p.id === pid
          ? { ...p, isFinalist: status, isSemiFinalist: status !== 1 ? null : p.isSemiFinalist, juaraRank: status !== 1 ? null : p.juaraRank }
          : p
      ),
    })),
  };
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/pendaftar/${pid}/finalist`, {
      method: "POST",
      body: { status },
      credentials: "include",
    });
  } catch (e: any) {
    state.value = before;
    notify.error(e?.data?.statusMessage || "Gagal mengubah status kualifikasi");
  } finally {
    busy.value = null;
  }
}

async function setSemiFinalistStatus(pid: number, status: 0 | 1 | null) {
  busy.value = pid;
  const before = JSON.parse(JSON.stringify(state.value));
  state.value = {
    ...state.value,
    sections: state.value.sections.map((sec: any) => ({
      ...sec,
      pendaftar: sec.pendaftar.map((p: any) =>
        p.id === pid
          ? { ...p, isSemiFinalist: status, juaraRank: status !== 1 ? null : p.juaraRank }
          : p
      ),
    })),
  };
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/pendaftar/${pid}/semi-finalist`, {
      method: "POST",
      body: { status },
      credentials: "include",
    });
  } catch (e: any) {
    state.value = before;
    notify.error(e?.data?.statusMessage || "Gagal mengubah status semi final");
  } finally {
    busy.value = null;
  }
}

async function setRank(pid: number, rank: 1 | 2 | 3) {
  busy.value = pid;
  state.value = {
    ...state.value,
    sections: state.value.sections.map((sec: any) => {
      if (!sec.pendaftar.some((p: any) => p.id === pid)) return sec;
      return {
        ...sec,
        pendaftar: sec.pendaftar.map((p: any) => {
          if (p.id === pid) return { ...p, juaraRank: rank };
          if (p.juaraRank === rank) return { ...p, juaraRank: null };
          return p;
        }),
      };
    }),
  };
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/juara`, {
      method: "POST",
      body: { pendaftarId: pid, rank },
      credentials: "include",
    });
  } catch (e: any) {
    await refresh();
    notify.error(e?.data?.statusMessage || "Gagal menyimpan Juara");
  } finally {
    busy.value = null;
  }
}

async function clearRank(pid: number) {
  busy.value = pid;
  state.value = {
    ...state.value,
    sections: state.value.sections.map((sec: any) => ({
      ...sec,
      pendaftar: sec.pendaftar.map((p: any) => (p.id === pid ? { ...p, juaraRank: null } : p)),
    })),
  };
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/juara`, {
      method: "DELETE",
      body: { pendaftarId: pid },
      credentials: "include",
    });
  } catch {
    await refresh();
    notify.error("Gagal menghapus pilihan Juara");
  } finally {
    busy.value = null;
  }
}

async function tutupKual(kid: string) {
  const ok = await notify.confirm({
    title: "Tutup Babak Kualifikasi",
    message: faseEnabled.value
      ? "Lanjutkan kategori ini ke babak Semi Final? Anda masih bisa membuka kembali Kualifikasi jika diperlukan."
      : "Lanjutkan kategori ini ke babak Final untuk memilih Juara 1, 2, dan 3?",
    confirmText: "Tutup & Lanjut",
    variant: "default",
  });
  if (!ok) return;
  busyAction.value = `tutup-kual-${kid}`;
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/kategori/${kid}/tutup-kualifikasi`, {
      method: "POST",
      credentials: "include",
    });
    state.value = {
      ...state.value,
      sections: state.value.sections.map((s: any) =>
        s.kategoriId === kid ? { ...s, tutupAt: Date.now() } : s
      ),
    };
    notify.success(
      faseEnabled.value
        ? "Kualifikasi selesai — lanjut ke Semi Final"
        : "Kualifikasi selesai — silakan pilih Juara 1, 2, dan 3"
    );
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menutup kualifikasi");
  } finally {
    busyAction.value = null;
  }
}

async function bukaKual(kid: string) {
  const ok = await notify.confirm({
    title: "Buka Kembali Kualifikasi",
    message: "Kembali ke babak Kualifikasi untuk mengubah peserta Lolos/Gugur? (Jika sudah ada Juara di kategori ini, hapus dulu pilihan juaranya.)",
    confirmText: "Buka Kualifikasi",
    variant: "default",
  });
  if (!ok) return;
  busyAction.value = `buka-kual-${kid}`;
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/kategori/${kid}/buka-kualifikasi`, {
      method: "POST",
      credentials: "include",
    });
    state.value = {
      ...state.value,
      sections: state.value.sections.map((s: any) =>
        s.kategoriId === kid ? { ...s, tutupAt: null } : s
      ),
    };
    notify.success("Babak Kualifikasi dibuka kembali");
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal membuka kualifikasi");
  } finally {
    busyAction.value = null;
  }
}

async function tutupSemi(kid: string) {
  const ok = await notify.confirm({
    title: "Tutup Babak Semi Final",
    message: "Lanjutkan ke babak Final? Juara 1, 2, dan 3 akan dipilih dari peserta yang lolos Semi Final.",
    confirmText: "Tutup & Lanjut Final",
    variant: "default",
  });
  if (!ok) return;
  busyAction.value = `tutup-semi-${kid}`;
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/kategori/${kid}/tutup-semi-final`, {
      method: "POST",
      credentials: "include",
    });
    state.value = {
      ...state.value,
      sections: state.value.sections.map((s: any) =>
        s.kategoriId === kid ? { ...s, semiTutupAt: Date.now() } : s
      ),
    };
    notify.success("Semi Final selesai — silakan pilih Juara 1, 2, dan 3");
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menutup semi final");
  } finally {
    busyAction.value = null;
  }
}

async function bukaSemi(kid: string) {
  const ok = await notify.confirm({
    title: "Buka Kembali Semi Final",
    message: "Kembali ke babak Semi Final untuk mengubah peserta lolos? (Jika sudah ada Juara, hapus dulu pilihan juaranya.)",
    confirmText: "Buka Semi Final",
    variant: "default",
  });
  if (!ok) return;
  busyAction.value = `buka-semi-${kid}`;
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/kategori/${kid}/buka-semi-final`, {
      method: "POST",
      credentials: "include",
    });
    state.value = {
      ...state.value,
      sections: state.value.sections.map((s: any) =>
        s.kategoriId === kid ? { ...s, semiTutupAt: null } : s
      ),
    };
    notify.success("Babak Semi Final dibuka kembali");
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal membuka semi final");
  } finally {
    busyAction.value = null;
  }
}

// =================== Export Image ===================
const { downloadElementAsPng } = useExportPng();
const isCetakBusy = ref(false);
const hiddenPrint = ref<HTMLElement | null>(null);
const hiddenPrintData = ref<{
  lombaNama: string;
  lombaEmoji: string;
  kategoriNama: string;
  ageRange: string;
  peserta: any[];
  tanggalCetak: string;
} | null>(null);

const tanggalCetakStr = computed(() => formatTanggalCetak());

async function cetakSekarang() {
  if (isCetakBusy.value || !currentSection.value || !lombaId.value) return;
  isCetakBusy.value = true;
  try {
    hiddenPrintData.value = {
      lombaNama: state.value?.lomba?.nama || "",
      lombaEmoji: state.value?.lomba?.emoji || "",
      kategoriNama: currentSection.value.kategoriNama,
      ageRange: currentSection.value.ageRange || "",
      peserta: [...(currentSection.value.pendaftar || [])].sort(
        (a: any, b: any) => a.umur - b.umur || a.nomor.localeCompare(b.nomor)
      ),
      tanggalCetak: tanggalCetakStr.value,
    };
    await nextTick();
    if (!hiddenPrint.value) throw new Error("Print area not ready");
    const safeNama = (hiddenPrintData.value.lombaNama || "lomba").replace(/[^a-zA-Z0-9-_]+/g, "-");
    const safeKat = (hiddenPrintData.value.kategoriNama || "kategori").replace(/[^a-zA-Z0-9-_]+/g, "-");
    await downloadElementAsPng(hiddenPrint.value, `peserta-${safeNama}-${safeKat}.png`);
    notify.success(`Gambar daftar peserta ${currentSection.value.kategoriNama} berhasil diunduh`);
  } catch (e: any) {
    notify.error(e?.message || "Gagal mengunduh gambar");
  } finally {
    hiddenPrintData.value = null;
    isCetakBusy.value = false;
  }
}

async function selesaikanLomba() {
  const ok = await notify.confirm({
    title: "Selesaikan Perlombaan",
    message: "Selesaikan lomba ini dan kunci hasil juara?\n\nJuara 1, 2, dan 3 akan langsung diumumkan di halaman publik. Anda tetap bisa membuka kembali lomba jika perlu revisi.",
    confirmText: "Selesaikan Lomba",
    variant: "default",
  });
  if (!ok) return;
  busyAction.value = "selesai";
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}/selesai`, { method: "POST", credentials: "include" });
    state.value = { ...state.value, lomba: { ...state.value.lomba, status: "selesai" } };
    notify.success("Lomba selesai! Juara tampil di halaman publik.");
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menyelesaikan lomba");
  } finally {
    busyAction.value = null;
  }
}

async function bukaKembaliLomba() {
  const ok = await notify.confirm({
    title: "Buka Kembali Lomba",
    message: 'Buka kembali lomba ini?\n\nStatus kembali ke "Aktif" agar fase atau pilihan juara dapat diubah ulang.',
    confirmText: "Buka Kembali",
    variant: "default",
  });
  if (!ok) return;
  busyAction.value = "reopen";
  try {
    await $fetch(`/api/admin/lomba/${lombaId.value}`, {
      method: "PATCH",
      body: { status: "aktif" },
      credentials: "include",
    });
    state.value = { ...state.value, lomba: { ...state.value.lomba, status: "aktif" } };
    await refresh();
    state.value = data.value;
    notify.success("Lomba dibuka kembali — juara dapat diedit ulang");
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal membuka kembali lomba");
  } finally {
    busyAction.value = null;
  }
}
</script>

<template>
  <AdminShell
    :title="state?.lomba?.nama || 'Kelola Juara'"
    breadcrumb="Manajemen Lomba · Juara"
    back-to="/admin/lomba"
    back-label="Kembali ke Manajemen Lomba"
    active-nav="/admin/lomba"
  >
    <template #actions>
      <span
        v-if="state?.lomba && STATUS_BADGE[state.lomba.status]"
        :class="['status-badge', STATUS_BADGE[state.lomba.status].cls]"
      >
        <i class="fas fa-circle text-[6px]" aria-hidden="true" />
        <span>{{ STATUS_BADGE[state.lomba.status].label }}</span>
      </span>
      <span
        v-if="faseEnabled"
        class="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]"
      >
        <i class="fas fa-sitemap text-[10px]" aria-hidden="true" /> 3 Fase
      </span>
    </template>

    <StateError
      v-if="error"
      title="Gagal Memuat Data Juara"
      message="Data fase & peserta untuk lomba ini tidak dapat dimuat."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <div v-else-if="!state || !state.sections || state.sections.length === 0" class="card p-8 text-center">
      <i class="fas fa-list text-4xl text-[#CBD5E1] mb-2 block" aria-hidden="true" />
      <strong class="block text-[#111827] text-base">Lomba belum punya kategori</strong>
      <p class="text-xs text-[#4B5563] mt-1">Tambahkan kategori di Manajemen Lomba terlebih dahulu untuk mulai memilih Juara.</p>
      <NuxtLink to="/admin/lomba" class="btn btn-secondary btn-sm mt-4 inline-flex no-underline">
        <i class="fas fa-arrow-left" aria-hidden="true" /> Kembali ke Manajemen Lomba
      </NuxtLink>
    </div>

    <template v-else>
      <!-- Accessible Kategori Tabs with Readiness Indicator -->
      <div
        role="tablist"
        aria-label="Kategori lomba"
        class="flex gap-2 mb-4 overflow-x-auto no-scrollbar pb-1"
      >
        <button
          v-for="sec in state.sections"
          :key="sec.kategoriId"
          type="button"
          role="tab"
          :aria-selected="activeTab === sec.kategoriId"
          class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all min-h-[40px]"
          :class="
            activeTab === sec.kategoriId
              ? 'bg-primary border-primary text-white shadow-sm'
              : 'bg-white border-[#D8DDE6] text-[#4B5563] hover:border-primary/60 hover:text-primary'
          "
          @click="activeTab = sec.kategoriId"
        >
          <i :class="['fas', sec.kategoriIcon]" aria-hidden="true" />
          <span>{{ sec.kategoriNama }}</span>
          <span
            :class="[
              'text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums',
              activeTab === sec.kategoriId ? 'bg-white/25 text-white' : 'bg-[#F3F4F6] text-[#374151]',
            ]"
          >
            {{ sec.pendaftar.length }}
          </span>
          <i
            v-if="sectionIsReady(sec)"
            class="fas fa-circle-check text-xs"
            :class="activeTab === sec.kategoriId ? 'text-[#DCFCE7]' : 'text-[#15803D]'"
            title="Juara 1 & 2 sudah dipilih"
            aria-hidden="true"
          />
        </button>
      </div>

      <!-- Unified Section Card (Header + Search + Phase Content inside .juara-section!) -->
      <div v-if="currentSection" class="juara-section shadow-sm">
        <div class="juara-section-header">
          <div
            class="juara-section-icon border"
            :style="{
              background: currentSection.kategoriColorBg,
              color: pickReadableText(currentSection.kategoriColorBg, currentSection.kategoriColorText),
              borderColor: currentSection.kategoriColorBorder || '#E5E7EB',
            }"
            aria-hidden="true"
          >
            <i :class="['fas', currentSection.kategoriIcon]" />
          </div>
          <div class="flex-1 min-w-0">
            <h2 class="font-extrabold text-[15px] text-[#111827] leading-tight">{{ currentSection.kategoriNama }}</h2>
            <div class="text-xs text-[#4B5563]">{{ currentSection.ageRange }} · {{ currentSection.pendaftar.length }} peserta</div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="juara-status-pill" :class="liveKualStatus.readyToTutup ? 'ready' : 'pending'">
              Kual: {{ liveKualStatus.lolos }} Lolos · {{ liveKualStatus.gugur }} Gugur
            </span>
            <span
              v-if="faseEnabled"
              class="juara-status-pill"
              :class="liveSemiStatus.readyToTutup ? 'ready' : 'pending'"
            >
              Semi: {{ liveSemiStatus.lolos }} Lolos · {{ liveSemiStatus.gugur }} Gugur
            </span>
            <button
              type="button"
              class="juara-cetak-btn"
              :disabled="isCetakBusy || currentSection.pendaftar.length === 0"
              :title="`Download gambar daftar peserta ${currentSection.kategoriNama}`"
              :aria-label="`Download gambar kategori ${currentSection.kategoriNama}`"
              @click="cetakSekarang()"
            >
              <i :class="['fas', isCetakBusy ? 'fa-spinner fa-spin' : 'fa-image']" aria-hidden="true" />
              <span>{{ isCetakBusy ? "Render..." : "Image" }}</span>
            </button>
          </div>
        </div>

        <!-- Phase Banner -->
        <div
          v-if="getPhase(currentSection) === 'kual'"
          class="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-3 flex items-center justify-between flex-wrap gap-2.5"
        >
          <div class="text-xs text-[#92400E]">
            <i class="fas fa-hourglass-half mr-1" aria-hidden="true" />
            <strong>Babak Kualifikasi:</strong> Tandai setiap peserta Lolos atau Gugur, lalu tutup kualifikasi untuk lanjut.
          </div>
          <div v-if="!isLocked" class="flex items-center gap-2 flex-wrap">
            <span v-if="liveKualStatus.pending > 0" class="text-xs font-semibold text-[#92400E]">
              {{ liveKualStatus.pending }} belum ditentukan
            </span>
            <button
              type="button"
              class="btn btn-sm bg-[#92400E] hover:bg-[#78350F] text-white"
              :disabled="!liveKualStatus.readyToTutup || busyAction === 'tutup-kual-' + currentSection.kategoriId"
              @click="tutupKual(currentSection.kategoriId)"
            >
              <i
                class="fas"
                :class="busyAction === 'tutup-kual-' + currentSection.kategoriId ? 'fa-spinner fa-spin' : 'fa-lock'"
                aria-hidden="true"
              />
              <span>Tutup Kualifikasi</span>
            </button>
          </div>
        </div>

        <div
          v-else-if="getPhase(currentSection) === 'semi' && faseEnabled"
          class="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 py-3 flex items-center justify-between flex-wrap gap-2.5"
        >
          <div class="text-xs text-[#1E40AF]">
            <i class="fas fa-sitemap mr-1" aria-hidden="true" />
            <strong>Babak Semi Final:</strong> Tentukan peserta yang lolos ke Final.
          </div>
          <div v-if="!isLocked" class="flex items-center gap-2 flex-wrap">
            <span v-if="liveSemiStatus.pending > 0" class="text-xs font-semibold text-[#1E40AF]">
              {{ liveSemiStatus.pending }} belum ditentukan
            </span>
            <button
              type="button"
              class="btn btn-sm btn-secondary"
              :disabled="busyAction === 'buka-kual-' + currentSection.kategoriId"
              @click="bukaKual(currentSection.kategoriId)"
            >
              <i class="fas fa-arrow-left" aria-hidden="true" /> Buka Kual
            </button>
            <button
              type="button"
              class="btn btn-sm bg-[#1E40AF] hover:bg-[#1E3A8A] text-white"
              :disabled="!liveSemiStatus.readyToTutup || busyAction === 'tutup-semi-' + currentSection.kategoriId"
              @click="tutupSemi(currentSection.kategoriId)"
            >
              <i
                class="fas"
                :class="busyAction === 'tutup-semi-' + currentSection.kategoriId ? 'fa-spinner fa-spin' : 'fa-lock'"
                aria-hidden="true"
              />
              <span>Tutup Semi Final</span>
            </button>
          </div>
        </div>

        <div
          v-else
          class="bg-[#F0FDF4] border-b border-[#BBF7D0] px-4 py-3 flex items-center justify-between flex-wrap gap-2.5"
        >
          <div class="text-xs text-[#166534]">
            <i class="fas fa-trophy mr-1" aria-hidden="true" />
            <strong>Babak Final:</strong> Pilih Juara 1, 2, dan 3 dari daftar kandidat di bawah.
          </div>
          <button
            v-if="faseEnabled && !isLocked"
            type="button"
            class="btn btn-sm btn-secondary"
            :disabled="busyAction === 'buka-semi-' + currentSection.kategoriId"
            @click="bukaSemi(currentSection.kategoriId)"
          >
            <i class="fas fa-arrow-left" aria-hidden="true" /> Buka Semi
          </button>
          <button
            v-else-if="!faseEnabled && !isLocked"
            type="button"
            class="btn btn-sm btn-secondary"
            :disabled="busyAction === 'buka-kual-' + currentSection.kategoriId"
            @click="bukaKual(currentSection.kategoriId)"
          >
            <i class="fas fa-arrow-left" aria-hidden="true" /> Buka Kual
          </button>
        </div>

        <!-- Inner Padded Body -->
        <div class="p-3 sm:p-4 space-y-3.5">
          <!-- Final Podium Summary Strip -->
          <div
            v-if="getPhase(currentSection) === 'final'"
            class="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            <div
              v-for="rank in ([1, 2, 3] as const)"
              :key="rank"
              class="rounded-xl px-3 py-2.5 border flex items-center gap-2.5"
              :class="
                currentPodium[rank]
                  ? rank === 1
                    ? 'bg-[#FFFBEB] border-[#FCD34D]'
                    : rank === 2
                      ? 'bg-[#F8FAFC] border-[#CBD5E1]'
                      : 'bg-[#FFF7ED] border-[#FDBA74]'
                  : 'bg-[#F9FAFB] border-dashed border-[#D8DDE6]'
              "
            >
              <span class="text-xl leading-none flex-shrink-0" aria-hidden="true">
                {{ rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉" }}
              </span>
              <div class="min-w-0 flex-1">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-[#4B5563]">
                  Juara {{ rank }} {{ rank <= 2 ? "*" : "(opsional)" }}
                </div>
                <div class="text-xs font-extrabold truncate" :class="currentPodium[rank] ? 'text-[#111827]' : 'text-[#6B7280] font-medium'">
                  {{ currentPodium[rank]?.nama || "Belum dipilih" }}
                </div>
              </div>
            </div>
          </div>

          <!-- Search Participant Input -->
          <div v-if="currentSection.pendaftar.length > 5" class="relative">
            <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] text-xs" aria-hidden="true" />
            <input
              v-model="search"
              type="search"
              aria-label="Cari peserta di kategori ini"
              placeholder="Cari nama peserta di kategori ini..."
              class="input !py-2 !pl-9 !pr-9 text-xs"
            />
            <button
              v-if="search"
              type="button"
              aria-label="Bersihkan pencarian"
              class="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center"
              @click="search = ''"
            >
              <i class="fas fa-xmark text-xs" aria-hidden="true" />
            </button>
          </div>

          <!-- Empty phase / empty search state -->
          <div v-if="!currentPhaseHasItems" class="juara-empty justify-center py-8 flex-col text-center">
            <i class="fas fa-users-slash text-3xl text-[#CBD5E1]" aria-hidden="true" />
            <div class="text-sm font-bold text-[#374151]">
              {{ search ? "Tidak ada peserta yang cocok" : "Belum ada peserta di babak ini" }}
            </div>
            <button v-if="search" type="button" class="btn btn-secondary btn-sm mt-1" @click="search = ''">
              Hapus pencarian
            </button>
          </div>

          <!-- KUALIFIKASI LIST -->
          <template v-else-if="getPhase(currentSection) === 'kual'">
            <template v-for="group in kualGroups" :key="group.key">
              <div
                v-if="group.items.length > 0"
                class="rounded-xl border overflow-hidden"
                :style="{ borderColor: group.border, backgroundColor: group.bg }"
              >
                <div
                  class="flex items-center justify-between gap-2 px-3.5 py-2 border-b"
                  :style="{ borderColor: group.border, backgroundColor: group.headerBg }"
                >
                  <div class="flex items-center gap-2">
                    <i :class="['fas', group.icon, 'text-xs']" :style="{ color: group.color }" aria-hidden="true" />
                    <span class="text-xs font-extrabold uppercase tracking-wider" :style="{ color: group.color }">
                      {{ group.label }}
                    </span>
                  </div>
                  <span
                    class="text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                    :style="{ color: group.color, backgroundColor: hexToRgba(group.color, 0.14) }"
                  >
                    {{ group.items.length }}
                  </span>
                </div>
                <div class="p-2 space-y-1.5">
                  <div v-for="p in group.items" :key="p.id" class="juara-card bg-white rounded-lg border border-[#F1F5F9]">
                    <div class="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center font-bold text-xs flex-shrink-0" aria-hidden="true">
                      {{ getInitials(p.nama) }}
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="juara-nama">{{ p.nama }}</div>
                      <div class="juara-meta">{{ p.umur }} th · {{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}</div>
                    </div>
                    <div class="juara-actions">
                      <button
                        v-if="p.isFinalist !== 1"
                        type="button"
                        class="juara-btn bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] font-bold"
                        :disabled="isLocked || busy === p.id"
                        :aria-label="`Loloskan ${p.nama}`"
                        @click="setFinalistStatus(p.id, 1)"
                      >
                        <i class="fas fa-check" aria-hidden="true" />
                        <span class="btn-icon-text">Lolos</span>
                      </button>
                      <button
                        v-if="p.isFinalist !== 0"
                        type="button"
                        class="juara-btn bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] font-bold"
                        :disabled="isLocked || busy === p.id"
                        :aria-label="`Gugurkan ${p.nama}`"
                        @click="setFinalistStatus(p.id, 0)"
                      >
                        <i class="fas fa-xmark" aria-hidden="true" />
                        <span class="btn-icon-text">Gugur</span>
                      </button>
                      <button
                        v-if="p.isFinalist !== null"
                        type="button"
                        class="juara-btn bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#374151] font-semibold"
                        :disabled="isLocked || busy === p.id"
                        :aria-label="`Kembalikan ${p.nama} ke pending`"
                        title="Reset ke belum ditentukan"
                        @click="setFinalistStatus(p.id, null)"
                      >
                        <i class="fas fa-rotate-left" aria-hidden="true" />
                        <span class="btn-icon-text">Undo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </template>

          <!-- SEMI FINAL LIST -->
          <template v-else-if="getPhase(currentSection) === 'semi' && faseEnabled">
            <template v-for="group in semiGroups" :key="group.key">
              <div
                v-if="group.items.length > 0"
                class="rounded-xl border overflow-hidden"
                :style="{ borderColor: group.border, backgroundColor: group.bg }"
              >
                <div
                  class="flex items-center justify-between gap-2 px-3.5 py-2 border-b"
                  :style="{ borderColor: group.border, backgroundColor: group.headerBg }"
                >
                  <div class="flex items-center gap-2">
                    <i :class="['fas', group.icon, 'text-xs']" :style="{ color: group.color }" aria-hidden="true" />
                    <span class="text-xs font-extrabold uppercase tracking-wider" :style="{ color: group.color }">
                      {{ group.label }}
                    </span>
                  </div>
                  <span
                    class="text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                    :style="{ color: group.color, backgroundColor: hexToRgba(group.color, 0.14) }"
                  >
                    {{ group.items.length }}
                  </span>
                </div>
                <div class="p-2 space-y-1.5">
                  <div v-for="p in group.items" :key="p.id" class="juara-card bg-white rounded-lg border border-[#F1F5F9]">
                    <div class="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center font-bold text-xs flex-shrink-0" aria-hidden="true">
                      {{ getInitials(p.nama) }}
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="juara-nama">{{ p.nama }}</div>
                      <div class="juara-meta">{{ p.umur }} th · {{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}</div>
                    </div>
                    <div class="juara-actions">
                      <button
                        v-if="p.isSemiFinalist !== 1"
                        type="button"
                        class="juara-btn bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] font-bold"
                        :disabled="isLocked || busy === p.id"
                        :aria-label="`Loloskan ${p.nama} ke Final`"
                        @click="setSemiFinalistStatus(p.id, 1)"
                      >
                        <i class="fas fa-check" aria-hidden="true" />
                        <span class="btn-icon-text">Lolos</span>
                      </button>
                      <button
                        v-if="p.isSemiFinalist !== 0"
                        type="button"
                        class="juara-btn bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] font-bold"
                        :disabled="isLocked || busy === p.id"
                        :aria-label="`Gugurkan ${p.nama} di Semi Final`"
                        @click="setSemiFinalistStatus(p.id, 0)"
                      >
                        <i class="fas fa-xmark" aria-hidden="true" />
                        <span class="btn-icon-text">Gugur</span>
                      </button>
                      <button
                        v-if="p.isSemiFinalist !== null"
                        type="button"
                        class="juara-btn bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#374151] font-semibold"
                        :disabled="isLocked || busy === p.id"
                        :aria-label="`Kembalikan ${p.nama} ke pending`"
                        @click="setSemiFinalistStatus(p.id, null)"
                      >
                        <i class="fas fa-rotate-left" aria-hidden="true" />
                        <span class="btn-icon-text">Undo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </template>

          <!-- FINAL LIST -->
          <template v-else>
            <template v-for="group in finalGroups" :key="group.key">
              <div
                v-if="group.items.length > 0"
                class="rounded-xl border overflow-hidden"
                :style="{ borderColor: group.border, backgroundColor: group.bg }"
              >
                <div
                  class="flex items-center justify-between gap-2 px-3.5 py-2 border-b"
                  :style="{ borderColor: group.border, backgroundColor: group.headerBg }"
                >
                  <div class="flex items-center gap-2">
                    <i :class="['fas', group.icon, 'text-xs']" :style="{ color: group.color }" aria-hidden="true" />
                    <span class="text-xs font-extrabold uppercase tracking-wider" :style="{ color: group.color }">
                      {{ group.label }}
                    </span>
                  </div>
                  <span
                    class="text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                    :style="{ color: group.color, backgroundColor: hexToRgba(group.color, 0.14) }"
                  >
                    {{ group.items.length }}
                  </span>
                </div>
                <div class="p-2 space-y-1.5">
                  <template v-for="p in group.items" :key="p.id">
                    <div
                      v-if="group.key === 'eligible'"
                      :class="['juara-card bg-white rounded-lg border border-[#F1F5F9]', p.juaraRank ? 'is-juara-' + p.juaraRank : '']"
                    >
                      <span v-if="p.juaraRank" class="juara-medal" aria-hidden="true">
                        {{ p.juaraRank === 1 ? "🥇" : p.juaraRank === 2 ? "🥈" : "🥉" }}
                      </span>
                      <div v-else class="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center font-bold text-xs flex-shrink-0" aria-hidden="true">
                        {{ getInitials(p.nama) }}
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="juara-nama">{{ p.nama }}</div>
                        <div class="juara-meta">{{ p.umur }} th · {{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}</div>
                      </div>
                      <div class="juara-actions">
                        <button
                          v-for="rank in ([1, 2, 3] as const)"
                          :key="rank"
                          type="button"
                          :class="[`juara-rank-btn rank-${rank}`, { active: p.juaraRank === rank }]"
                          :disabled="isLocked || busy === p.id"
                          :aria-pressed="p.juaraRank === rank"
                          :aria-label="`Pilih ${p.nama} sebagai Juara ${rank}`"
                          :title="`Juara ${rank}`"
                          @click="setRank(p.id, rank)"
                        >
                          <span class="rank-icon" aria-hidden="true">{{ rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉" }}</span>
                          <span class="rank-num">{{ rank }}</span>
                        </button>
                        <button
                          v-if="p.juaraRank"
                          type="button"
                          class="juara-clear-btn !w-9 !h-9"
                          :disabled="isLocked || busy === p.id"
                          :aria-label="`Hapus peringkat juara ${p.nama}`"
                          title="Hapus pilihan juara"
                          @click="clearRank(p.id)"
                        >
                          <i class="fas fa-xmark" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div v-else class="juara-card bg-white rounded-lg border border-[#F1F5F9]">
                      <div class="w-9 h-9 rounded-full bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center font-bold text-xs flex-shrink-0" aria-hidden="true">
                        {{ getInitials(p.nama) }}
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="juara-nama">{{ p.nama }}</div>
                        <div class="juara-meta">{{ p.umur }} th · {{ p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan" }}</div>
                      </div>
                      <span class="status-badge status-rejected ml-auto">Gugur</span>
                    </div>
                  </template>
                </div>
              </div>
            </template>
          </template>
        </div>
      </div>

      <!-- Selesaikan Lomba Card (with exact missing-category checklist!) -->
      <div v-if="state && !isLocked" class="mt-5 card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex-1 min-w-0">
          <h3 class="text-sm font-extrabold text-[#111827]">Selesaikan Perlombaan</h3>
          <p v-if="liveAllReady" class="text-xs text-[#15803D] font-semibold mt-0.5">
            <i class="fas fa-circle-check mr-1" aria-hidden="true" />
            Semua kategori sudah memiliki Juara 1 &amp; 2. Siap diumumkan ke publik!
          </p>
          <p v-else class="text-xs text-[#92400E] mt-0.5">
            <i class="fas fa-circle-info mr-1" aria-hidden="true" />
            Belum lengkap Juara 1 &amp; 2 di: <strong>{{ missingReadinessNames.join(", ") }}</strong>
          </p>
        </div>
        <button
          type="button"
          class="btn btn-primary btn-sm flex-shrink-0"
          :disabled="!liveAllReady || busyAction === 'selesai'"
          @click="selesaikanLomba"
        >
          <i class="fas" :class="busyAction === 'selesai' ? 'fa-spinner fa-spin' : 'fa-flag-checkered'" aria-hidden="true" />
          <span>Selesaikan Lomba</span>
        </button>
      </div>

      <!-- Buka Kembali Lomba Card -->
      <div v-if="state && isLocked" class="mt-5 card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-l-amber-500">
        <div class="flex-1 min-w-0">
          <h3 class="text-sm font-extrabold text-[#111827]">Lomba Sudah Selesai &amp; Terkunci</h3>
          <p class="text-xs text-[#4B5563] mt-0.5">
            Juara sudah tampil di halaman publik. Jika perlu revisi juara, buka kembali lomba untuk mengedit ulang.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-sm flex-shrink-0"
          :disabled="busyAction === 'reopen'"
          @click="bukaKembaliLomba"
        >
          <i class="fas" :class="busyAction === 'reopen' ? 'fa-spinner fa-spin' : 'fa-lock-open'" aria-hidden="true" />
          <span>Buka Kembali</span>
        </button>
      </div>
    </template>
  </AdminShell>

  <!-- Hidden printable area for PNG export (includes JK column!) -->
  <div
    v-if="hiddenPrintData"
    aria-hidden="true"
    style="position: fixed; left: -10000px; top: 0; pointer-events: none;"
  >
    <div ref="hiddenPrint" class="juara-print-card">
      <div class="juara-print-header">
        <span class="juara-print-emoji">{{ hiddenPrintData.lombaEmoji }}</span>
        <h1 class="juara-print-title">{{ hiddenPrintData.lombaNama }}</h1>
      </div>
      <div class="juara-print-body">
        <p class="juara-print-kategori">
          <strong>Kategori:</strong> {{ hiddenPrintData.kategoriNama }}<span v-if="hiddenPrintData.ageRange"> · {{ hiddenPrintData.ageRange }}</span>
        </p>
        <p class="juara-print-meta">
          {{ hiddenPrintData.peserta.length }} peserta · Dicetak {{ hiddenPrintData.tanggalCetak }}
        </p>
        <table class="juara-print-table">
          <thead>
            <tr>
              <th class="juara-print-th-no">No</th>
              <th class="juara-print-th-nama">Nama Peserta</th>
              <th class="juara-print-th-jk">JK</th>
              <th class="juara-print-th-umur">Umur</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="hiddenPrintData.peserta.length === 0">
              <td colspan="4" class="juara-print-empty">Belum ada peserta di kategori ini.</td>
            </tr>
            <tr v-for="(p, i) in hiddenPrintData.peserta" :key="p.id">
              <td class="juara-print-td-no">{{ i + 1 }}</td>
              <td class="juara-print-td-nama">{{ p.nama }}</td>
              <td class="juara-print-td-jk">{{ p.jenisKelamin }}</td>
              <td class="juara-print-td-umur">{{ p.umur }} th</td>
            </tr>
          </tbody>
        </table>
        <p class="juara-print-footer">Daftar Peserta · {{ hiddenPrintData.lombaNama }} · {{ hiddenPrintData.kategoriNama }}</p>
      </div>
    </div>
  </div>
</template>

<style>
.juara-print-card {
  background: #FFFFFF;
  border: 1px solid #E5E7EB;
  border-radius: 12px;
  overflow: hidden;
  width: 720px;
  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  color: #1F2937;
}
.juara-print-header {
  background: linear-gradient(135deg, #D91B1B 0%, #9D1010 100%);
  padding: 20px 24px;
  display: flex; align-items: center; gap: 14px;
}
.juara-print-emoji { font-size: 32px; line-height: 1; flex-shrink: 0; }
.juara-print-title { font-size: 24px; font-weight: 800; color: #FFFFFF; line-height: 1.15; margin: 0; }
.juara-print-body { padding: 20px 24px 24px; }
.juara-print-kategori { font-size: 14px; color: #111827; margin: 0 0 4px; font-weight: 700; }
.juara-print-meta { font-size: 12px; color: #4B5563; margin: 0 0 16px; }
.juara-print-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 4px; }
.juara-print-table th, .juara-print-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #E5E7EB; vertical-align: middle; }
.juara-print-table thead th { background: #FEF2F2; color: #9D1010; font-weight: 800; font-size: 11px; text-transform: uppercase; border-bottom: 1.5px solid #FECACA; }
.juara-print-table tbody tr:last-child td { border-bottom: none; }
.juara-print-table tbody tr:nth-child(even) td { background: #FAFAFA; }
.juara-print-th-no, .juara-print-td-no { width: 52px; text-align: center; font-variant-numeric: tabular-nums; }
.juara-print-th-jk, .juara-print-td-jk { width: 56px; text-align: center; font-weight: 700; }
.juara-print-th-umur, .juara-print-td-umur { width: 80px; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.juara-print-td-nama { font-weight: 700; color: #111827; font-size: 13px; word-break: break-word; }
.juara-print-empty { text-align: center; color: #6B7280; padding: 28px 14px; font-size: 13px; }
.juara-print-footer { margin: 18px 0 0; padding-top: 12px; border-top: 1px dashed #E5E7EB; text-align: center; font-size: 11px; color: #6B7280; }
</style>
