<script setup lang="ts">
// LombaModal — responsive, accessible create/edit lomba modal.
// Collapses k_anak_l + k_anak_p into a single "Anak" PJ & Jadwal block.
import { displayKategoriName, dateStrToTs, tsToUtcDateStr } from "~/utils/format";
import { pickReadableText } from "~/utils/color";
import { APP_CONFIG } from "~/utils/constants";

const props = defineProps<{
  editing: any | null;
  kats: any[];
  nextUrutan: number;
  saving?: boolean;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "save", data: any): void;
}>();

const EMOJI_OPTIONS = ["🏆", "🍪", "🏃", "🪢", "🌴", "💧", "🎤", "🪑", "🥚", "🎯", "🏐", "🎲", "🎨", "🎭", "📚", "🚌"];
const MAX_PJ_PER_KAT = APP_CONFIG.MAX_PJ_PER_KAT;

const nama = ref(props.editing?.nama || "");
const emoji = ref(props.editing?.emoji || "🏆");
const deskripsi = ref(props.editing?.deskripsi || "");
const syarat = ref((props.editing?.syarat || []).join("\n"));
const kategoriEligible = ref<string[]>(props.editing?.kategoriEligible || []);
const pjByKategori = ref<Record<string, any[]>>(
  Object.fromEntries(
    Object.entries(props.editing?.pjByKategori || {})
      .filter(([, v]) => Array.isArray(v))
      .map(([k, v]) => [k, (v as any[]).filter((p) => p && typeof p.nama === "string")])
  )
);
const status = ref(props.editing?.status || "aktif");
const urutan = ref(props.editing?.urutan ?? props.nextUrutan);
const pendaftaranDibuka = ref(props.editing?.pendaftaranDibuka ?? true);
const faseEnabled = ref(props.editing?.faseEnabled ?? false);
const jadwalByKategori = ref<Record<string, any>>(
  Object.fromEntries(
    Object.entries(props.editing?.jadwalByKategori || {})
      .filter(([, v]) => v && typeof v === "object" && ((v as any).tanggal !== null || (v as any).jam !== null))
      .map(([k, v]) => [k, { kategoriId: k, tanggal: (v as any).tanggal ?? null, jam: (v as any).jam ?? null }])
  )
);
const err = ref("");
const namaInputRef = ref<HTMLInputElement | null>(null);

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && !props.saving) emit("close");
}
onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  if (import.meta.client) document.body.style.overflow = "hidden";
  nextTick(() => namaInputRef.value?.focus());
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (import.meta.client) document.body.style.overflow = "";
});

const groups = computed(() => {
  const seen = new Map<string, { publicName: string; katIds: string[]; sampleKat?: any }>();
  const ordered: any[] = [];
  for (const katId of kategoriEligible.value) {
    const sample = props.kats.find((k) => k.id === katId);
    const publicName = displayKategoriName(katId, sample);
    let g = seen.get(publicName);
    if (!g) {
      g = { publicName, katIds: [katId], sampleKat: sample };
      seen.set(publicName, g);
      ordered.push(g);
    } else {
      g.katIds.push(katId);
    }
  }
  return ordered;
});

const orderedKats = computed(() => {
  return [...props.kats].sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
});

function toggleKat(id: string) {
  if (kategoriEligible.value.includes(id)) {
    kategoriEligible.value = kategoriEligible.value.filter((x) => x !== id);
    const { [id]: _, ...restP } = pjByKategori.value;
    pjByKategori.value = restP;
    const { [id]: _j, ...restJ } = jadwalByKategori.value;
    jadwalByKategori.value = restJ;
  } else {
    kategoriEligible.value = [...kategoriEligible.value, id];
    const siblingId = id === "k_anak_l" ? "k_anak_p" : id === "k_anak_p" ? "k_anak_l" : null;
    const siblingPjs =
      siblingId && kategoriEligible.value.includes(siblingId)
        ? pjByKategori.value[siblingId]
        : null;
    pjByKategori.value = {
      ...pjByKategori.value,
      [id]:
        siblingPjs && siblingPjs.length > 0
          ? siblingPjs.map((p: any) => ({ nama: p.nama, kontak: p.kontak }))
          : [{ nama: "", kontak: null }],
    };
    if (siblingId && jadwalByKategori.value[siblingId]) {
      const sj = jadwalByKategori.value[siblingId];
      jadwalByKategori.value = {
        ...jadwalByKategori.value,
        [id]: { kategoriId: id, tanggal: sj.tanggal, jam: sj.jam },
      };
    }
  }
}

function addPjForGroup(katIds: string[]) {
  const next = { ...pjByKategori.value };
  for (const katId of katIds) {
    const list = next[katId] || [];
    if (list.length >= MAX_PJ_PER_KAT) continue;
    next[katId] = [...list, { nama: "", kontak: null }];
  }
  pjByKategori.value = next;
}

function removePjForGroup(katIds: string[], index: number) {
  const canRemove = katIds.every((kid) => (pjByKategori.value[kid] || []).length > 1);
  if (!canRemove) return;
  const next = { ...pjByKategori.value };
  for (const katId of katIds) {
    next[katId] = (next[katId] || []).filter((_, i) => i !== index);
  }
  pjByKategori.value = next;
}

function setPjForGroup(katIds: string[], index: number, field: "nama" | "kontak", value: string) {
  const next = { ...pjByKategori.value };
  for (const katId of katIds) {
    const list = next[katId] || [];
    next[katId] = list.map((p: any, i: number) =>
      i === index
        ? { nama: field === "nama" ? value : p.nama, kontak: field === "kontak" ? (value || null) : p.kontak }
        : p
    );
  }
  pjByKategori.value = next;
}

function setJadwalForGroup(katIds: string[], field: "tanggal" | "jam", value: string | null) {
  const next = { ...jadwalByKategori.value };
  for (const katId of katIds) {
    const cur = next[katId] || { kategoriId: katId, tanggal: null, jam: null };
    const j: any = { ...cur, kategoriId: katId };
    if (field === "tanggal") {
      j.tanggal = value ? dateStrToTs(value) : null;
    } else {
      j.jam = value || null;
    }
    if (j.tanggal === null && j.jam === null) {
      delete next[katId];
    } else {
      next[katId] = j;
    }
  }
  jadwalByKategori.value = next;
}

function clearJadwalForGroup(katIds: string[]) {
  const next = { ...jadwalByKategori.value };
  for (const katId of katIds) delete next[katId];
  jadwalByKategori.value = next;
}

function formatRange(min: number, max: number): string {
  if (max >= 999) return `${min}+ tahun`;
  return `${min}–${max} tahun`;
}

function headerStyleFor(kat?: any) {
  const bg = kat?.colorBg || "#F3F4F6";
  const color = pickReadableText(bg, kat?.colorText);
  return { background: bg, color };
}

function submit() {
  if (props.saving) return;
  err.value = "";
  if (!nama.value.trim()) {
    err.value = "Nama lomba wajib diisi";
    namaInputRef.value?.focus();
    return;
  }
  if (kategoriEligible.value.length === 0) {
    err.value = "Pilih minimal 1 kategori lomba";
    return;
  }
  for (const katId of kategoriEligible.value) {
    const list = pjByKategori.value[katId] || [];
    const name = displayKategoriName(katId, props.kats.find((k) => k.id === katId));
    if (list.length === 0) {
      err.value = `Kategori "${name}" minimal memiliki 1 PJ`;
      return;
    }
    for (const pj of list) {
      if (!pj.nama.trim()) {
        err.value = `Semua nama PJ di kategori "${name}" wajib diisi`;
        return;
      }
    }
  }
  const pjList: any[] = [];
  for (const katId of kategoriEligible.value) {
    for (const pj of pjByKategori.value[katId] || []) {
      pjList.push({
        kategoriId: katId,
        pjNama: pj.nama.trim(),
        pjKontak: typeof pj.kontak === "string" ? (pj.kontak.trim() || null) : null,
      });
    }
  }
  const jadwalList: any[] = [];
  for (const katId of kategoriEligible.value) {
    const j = jadwalByKategori.value[katId];
    if (j && (j.tanggal !== null || j.jam !== null)) jadwalList.push(j);
  }
  emit("save", {
    id: props.editing?.id,
    nama: nama.value.trim(),
    emoji: emoji.value,
    deskripsi: deskripsi.value.trim() || null,
    syarat: syarat.value.split("\n").map((s: string) => s.trim()).filter(Boolean),
    kategoriEligible: kategoriEligible.value,
    pjList,
    jadwalList,
    status: status.value,
    urutan: urutan.value,
    finalisCount: 5,
    pendaftaranDibuka: pendaftaranDibuka.value,
    faseEnabled: faseEnabled.value,
  });
}

const statusOptions = [
  { value: "aktif", label: "Aktif", icon: "fa-circle-check", desc: "Tampil di publik & siap jalan" },
  { value: "draft", label: "Draft", icon: "fa-file-pen", desc: "Disembunyikan dari publik" },
  { value: "selesai", label: "Selesai", icon: "fa-trophy", desc: "Lomba berakhir & terkunci" },
];
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 bg-slate-900/55 backdrop-blur-[2px] z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lomba-modal-title"
      @click="!saving && emit('close')"
    >
      <div
        class="bg-white rounded-2xl max-w-[660px] w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl border border-[#E6E9EF]"
        @click.stop
      >
        <!-- Header -->
        <div class="px-4 sm:px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 flex-shrink-0 bg-gradient-to-r from-[#FFF5F5] to-white">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-11 h-11 rounded-xl bg-white border-2 border-primary-light shadow-sm flex items-center justify-center text-2xl flex-shrink-0" aria-hidden="true">
              {{ emoji || "🏆" }}
            </div>
            <div class="min-w-0">
              <h3 id="lomba-modal-title" class="text-base font-extrabold text-[#111827] truncate">
                {{ editing ? "Edit Lomba" : "Tambah Lomba Baru" }}
              </h3>
              <p class="text-xs text-[#4B5563] truncate">
                {{ editing ? "Perbarui informasi, kategori, jadwal, dan PJ" : "Lengkapi detail lomba untuk tampil di halaman warga" }}
              </p>
            </div>
          </div>
          <button
            type="button"
            :disabled="saving"
            class="w-9 h-9 rounded-xl bg-white border border-[#E5E7EB] text-[#4B5563] flex items-center justify-center hover:bg-[#F3F4F6] hover:text-[#111827] transition-colors flex-shrink-0 disabled:opacity-45"
            aria-label="Tutup modal"
            @click="emit('close')"
          >
            <i class="fas fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <!-- Body -->
        <div class="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          <!-- SECTION 1: Identitas -->
          <section>
            <div class="flex items-center gap-2.5 mb-3">
              <div class="w-6 h-6 rounded-full bg-primary text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0">1</div>
              <h4 class="text-xs font-extrabold text-[#111827] uppercase tracking-wider">Identitas Lomba</h4>
            </div>

            <div class="space-y-4 sm:pl-8">
              <div>
                <label for="lm-nama" class="flex items-center gap-1 text-xs font-bold text-[#374151] mb-1.5">
                  Nama Lomba <span class="text-primary">*</span>
                </label>
                <input
                  id="lm-nama"
                  ref="namaInputRef"
                  v-model="nama"
                  class="input"
                  :class="err && !nama.trim() ? 'input-error' : ''"
                  placeholder="Contoh: Makan Kerupuk"
                  autocomplete="off"
                />
              </div>

              <div>
                <span class="block text-xs font-bold text-[#374151] mb-1.5">Pilih Ikon Lomba</span>
                <div class="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  <button
                    v-for="em in EMOJI_OPTIONS"
                    :key="em"
                    type="button"
                    :aria-pressed="emoji === em"
                    :aria-label="`Pilih ikon ${em}`"
                    class="h-11 sm:aspect-square sm:h-auto text-xl border-2 rounded-xl flex items-center justify-center transition-all hover:scale-105"
                    :class="emoji === em ? 'bg-primary-light border-primary shadow-sm ring-2 ring-primary/15' : 'bg-white border-[#E5E7EB] hover:border-primary/50'"
                    @click="emoji = em"
                  >
                    {{ em }}
                  </button>
                </div>
              </div>

              <div>
                <label for="lm-deskripsi" class="block text-xs font-bold text-[#374151] mb-1.5">
                  Deskripsi <span class="text-[11px] text-[#6B7280] font-normal">(opsional)</span>
                </label>
                <textarea
                  id="lm-deskripsi"
                  v-model="deskripsi"
                  class="input"
                  rows="2"
                  placeholder="Deskripsi singkat keseruan lomba ini..."
                />
              </div>
            </div>
          </section>

          <div class="border-t border-dashed border-[#E5E7EB]" />

          <!-- SECTION 2: Syarat -->
          <section>
            <div class="flex items-center gap-2.5 mb-3">
              <div class="w-6 h-6 rounded-full bg-primary text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0">2</div>
              <h4 class="text-xs font-extrabold text-[#111827] uppercase tracking-wider">Syarat &amp; Ketentuan</h4>
            </div>

            <div class="sm:pl-8">
              <label for="lm-syarat" class="sr-only">Syarat dan ketentuan lomba</label>
              <textarea
                id="lm-syarat"
                v-model="syarat"
                class="input font-mono text-xs leading-relaxed"
                rows="4"
                :placeholder="'Contoh:\nTidak diperbolehkan menggunakan tangan\nDaftar maksimal 30 menit sebelum mulai\nKeputusan panitia bersifat mutlak'"
              />
              <p class="text-xs text-[#4B5563] mt-1.5 flex items-center gap-1.5">
                <i class="fas fa-circle-info text-[#6B7280]" aria-hidden="true" />
                <span>Tulis <strong>1 syarat per baris</strong> (tanpa perlu mengetik tanda bullet).</span>
              </p>
            </div>
          </section>

          <div class="border-t border-dashed border-[#E5E7EB]" />

          <!-- SECTION 3: Kategori & PJ -->
          <section>
            <div class="flex items-center gap-2.5 mb-1">
              <div class="w-6 h-6 rounded-full bg-primary text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0">3</div>
              <h4 class="text-xs font-extrabold text-[#111827] uppercase tracking-wider">Kategori, Jadwal &amp; PJ</h4>
              <span class="text-primary font-bold">*</span>
            </div>
            <p class="text-xs text-[#4B5563] mb-3 sm:pl-8">
              Pilih kategori peserta yang dibuka, lalu atur jadwal pelaksanaan dan minimal 1 PJ.
            </p>

            <div class="sm:pl-8">
              <div
                v-if="orderedKats.length === 0"
                class="mb-3 p-4 bg-[#F9FAFB] border border-dashed border-[#D1D5DB] rounded-xl text-center"
              >
                <i class="fas fa-tags text-2xl text-[#9CA3AF] mb-1.5" aria-hidden="true" />
                <p class="text-xs text-[#4B5563]">
                  Belum ada kategori. Buat dulu di
                  <NuxtLink to="/admin/pengaturan?tab=kategori" class="font-bold text-primary underline">Pengaturan → Kategori</NuxtLink>.
                </p>
              </div>

              <div v-else class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mb-3">
                <button
                  v-for="k in orderedKats"
                  :key="k.id"
                  type="button"
                  :aria-pressed="kategoriEligible.includes(k.id)"
                  class="relative flex items-center gap-2.5 p-2.5 border-2 rounded-xl text-left transition-all"
                  :class="kategoriEligible.includes(k.id) ? 'border-primary shadow-sm' : 'bg-white border-[#E5E7EB] hover:border-primary/40'"
                  :style="kategoriEligible.includes(k.id) ? { background: k.colorBg } : {}"
                  @click="toggleKat(k.id)"
                >
                  <div
                    class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border"
                    :style="{
                      background: kategoriEligible.includes(k.id) ? '#fff' : k.colorBg,
                      color: pickReadableText(kategoriEligible.includes(k.id) ? '#ffffff' : k.colorBg, k.colorText),
                      borderColor: kategoriEligible.includes(k.id) ? (k.colorBorder || '#E5E7EB') : 'transparent',
                    }"
                    aria-hidden="true"
                  >
                    <i :class="['fas', k.icon, 'text-sm']" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <div
                      class="text-xs font-bold truncate"
                      :style="kategoriEligible.includes(k.id) ? { color: pickReadableText(k.colorBg, k.colorText) } : { color: '#111827' }"
                    >
                      {{ k.nama }}
                    </div>
                    <div
                      class="text-[11px] truncate"
                      :style="kategoriEligible.includes(k.id) ? { color: pickReadableText(k.colorBg, k.colorText), opacity: 0.85 } : { color: '#4B5563' }"
                    >
                      {{ formatRange(k.min, k.max) }}
                    </div>
                  </div>
                  <div
                    v-if="kategoriEligible.includes(k.id)"
                    class="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center flex-shrink-0"
                    aria-hidden="true"
                  >
                    <i class="fas fa-check text-[10px]" />
                  </div>
                </button>
              </div>

              <div
                v-if="orderedKats.length > 0 && kategoriEligible.length === 0"
                class="mb-3 p-3 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl flex items-start gap-2"
              >
                <i class="fas fa-arrow-up text-[#92400E] text-xs mt-0.5" aria-hidden="true" />
                <p class="text-xs text-[#92400E]">
                  <strong>Belum ada kategori dipilih.</strong> Klik minimal 1 kartu kategori di atas.
                </p>
              </div>

              <!-- PJ & Jadwal cards -->
              <div v-if="kategoriEligible.length > 0" class="space-y-3">
                <div
                  v-for="g in groups"
                  :key="g.publicName"
                  class="border border-[#D8DDE6] rounded-xl overflow-hidden shadow-sm"
                >
                  <div
                    class="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    :style="headerStyleFor(g.sampleKat)"
                  >
                    <div class="flex items-center gap-2 min-w-0">
                      <i :class="['fas', g.sampleKat?.icon || 'fa-tag', 'text-sm flex-shrink-0']" aria-hidden="true" />
                      <span class="text-xs font-extrabold truncate">{{ g.publicName }}</span>
                      <span v-if="g.katIds.length > 1" class="text-[10px] font-semibold opacity-85 truncate">
                        (Laki-laki &amp; Perempuan)
                      </span>
                    </div>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/85 text-[#111827] flex-shrink-0">
                      {{ (pjByKategori[g.katIds[0]] || []).length }} PJ
                    </span>
                  </div>

                  <!-- Jadwal -->
                  <div class="px-3.5 pt-3 pb-3 bg-white">
                    <div class="flex items-center justify-between mb-2">
                      <span class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide flex items-center gap-1.5">
                        <i class="fas fa-calendar-day" aria-hidden="true" /> Jadwal Pelaksanaan
                      </span>
                      <button
                        v-if="jadwalByKategori[g.katIds[0]]?.tanggal || jadwalByKategori[g.katIds[0]]?.jam"
                        type="button"
                        class="text-[11px] font-semibold text-[#6B7280] hover:text-primary"
                        @click="clearJadwalForGroup(g.katIds)"
                      >
                        Kosongkan
                      </button>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label :for="`lm-tgl-${g.katIds[0]}`" class="block text-[11px] font-semibold text-[#4B5563] mb-1">
                          Tanggal
                        </label>
                        <input
                          :id="`lm-tgl-${g.katIds[0]}`"
                          type="date"
                          class="input text-xs"
                          :value="jadwalByKategori[g.katIds[0]]?.tanggal ? tsToUtcDateStr(jadwalByKategori[g.katIds[0]].tanggal) : ''"
                          @change="setJadwalForGroup(g.katIds, 'tanggal', ($event.target as HTMLInputElement).value || null)"
                        />
                      </div>
                      <div>
                        <label :for="`lm-jam-${g.katIds[0]}`" class="block text-[11px] font-semibold text-[#4B5563] mb-1">
                          Jam Mulai
                        </label>
                        <input
                          :id="`lm-jam-${g.katIds[0]}`"
                          type="time"
                          class="input text-xs"
                          :value="jadwalByKategori[g.katIds[0]]?.jam || ''"
                          @change="setJadwalForGroup(g.katIds, 'jam', ($event.target as HTMLInputElement).value || null)"
                        />
                      </div>
                    </div>
                  </div>

                  <!-- PJ list -->
                  <div class="px-3.5 py-3 bg-[#FAFAFB] border-t border-dashed border-[#E5E7EB]">
                    <div class="text-[11px] font-bold text-[#4B5563] uppercase tracking-wide mb-2 flex items-center justify-between">
                      <span class="flex items-center gap-1.5"><i class="fas fa-user-tie" aria-hidden="true" /> Penanggung Jawab</span>
                      <span class="normal-case font-medium text-[#6B7280]">min 1, maks {{ MAX_PJ_PER_KAT }}</span>
                    </div>
                    <div class="space-y-2">
                      <div
                        v-for="(pj, idx) in (pjByKategori[g.katIds[0]] || [])"
                        :key="idx"
                        class="flex gap-2 items-start sm:items-center"
                      >
                        <div class="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            class="input text-xs"
                            :value="pj.nama"
                            :aria-label="`Nama PJ ${idx + 1} kategori ${g.publicName}`"
                            @input="setPjForGroup(g.katIds, idx, 'nama', ($event.target as HTMLInputElement).value)"
                            placeholder="Nama PJ (cth: Bu Yuni)"
                          />
                          <input
                            class="input text-xs"
                            :value="pj.kontak || ''"
                            :aria-label="`Kontak WA PJ ${idx + 1} kategori ${g.publicName}`"
                            @input="setPjForGroup(g.katIds, idx, 'kontak', ($event.target as HTMLInputElement).value)"
                            placeholder="No. WA / Kontak (opsional)"
                          />
                        </div>
                        <button
                          v-if="(pjByKategori[g.katIds[0]] || []).length > 1"
                          type="button"
                          class="w-9 h-9 rounded-lg bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center hover:bg-[#DC2626] hover:text-white flex-shrink-0 transition-colors"
                          :aria-label="`Hapus PJ ${pj.nama || idx + 1}`"
                          title="Hapus PJ"
                          @click="removePjForGroup(g.katIds, idx)"
                        >
                          <i class="fas fa-xmark text-sm" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <button
                      v-if="(pjByKategori[g.katIds[0]] || []).length < MAX_PJ_PER_KAT"
                      type="button"
                      class="mt-2.5 w-full text-xs font-bold text-[#9D1010] bg-white border border-dashed border-[#F18181] rounded-lg py-2 hover:bg-[#FFF5F5] hover:border-primary transition-colors flex items-center justify-center gap-1.5"
                      @click="addPjForGroup(g.katIds)"
                    >
                      <i class="fas fa-plus text-[10px]" aria-hidden="true" /> Tambah PJ
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div class="border-t border-dashed border-[#E5E7EB]" />

          <!-- SECTION 4: Pengaturan Tambahan -->
          <section>
            <div class="flex items-center gap-2.5 mb-3">
              <div class="w-6 h-6 rounded-full bg-primary text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0">4</div>
              <h4 class="text-xs font-extrabold text-[#111827] uppercase tracking-wider">Pengaturan Tambahan</h4>
            </div>

            <div class="space-y-4 sm:pl-8">
              <div>
                <span class="block text-xs font-bold text-[#374151] mb-1.5">Status Lomba</span>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    v-for="s in statusOptions"
                    :key="s.value"
                    type="button"
                    :aria-pressed="status === s.value"
                    class="flex sm:flex-col items-center sm:text-center gap-2.5 sm:gap-1 p-3 border-2 rounded-xl transition-all text-left"
                    :class="status === s.value ? 'border-primary bg-[#FFF5F5]' : 'bg-white border-[#E5E7EB] hover:border-primary/40'"
                    @click="status = s.value"
                  >
                    <i :class="['fas', s.icon, 'text-base', status === s.value ? 'text-primary' : 'text-[#6B7280]']" aria-hidden="true" />
                    <div class="min-w-0">
                      <div class="text-xs font-extrabold text-[#111827]">{{ s.label }}</div>
                      <div class="text-[11px] text-[#4B5563] leading-snug">{{ s.desc }}</div>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label for="lm-urutan" class="block text-xs font-bold text-[#374151] mb-1.5">Urutan Tampil</label>
                <input
                  id="lm-urutan"
                  v-model.number="urutan"
                  type="number"
                  min="0"
                  class="input max-w-[160px]"
                />
                <p class="text-xs text-[#6B7280] mt-1">Angka lebih kecil tampil lebih atas di halaman publik.</p>
              </div>

              <!-- Toggle: Pendaftaran dibuka -->
              <button
                type="button"
                role="switch"
                :aria-checked="pendaftaranDibuka"
                class="w-full flex items-center justify-between gap-3 p-3.5 border-2 rounded-xl text-left transition-colors"
                :class="pendaftaranDibuka ? 'border-primary bg-[#FFF5F5]' : 'bg-white border-[#E5E7EB] hover:border-primary/40'"
                @click="pendaftaranDibuka = !pendaftaranDibuka"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <div
                    class="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                    :class="pendaftaranDibuka ? 'bg-primary text-white' : 'bg-[#F3F4F6] text-[#4B5563]'"
                    aria-hidden="true"
                  >
                    <i class="fas fa-door-open" />
                  </div>
                  <div class="min-w-0">
                    <div class="text-xs font-extrabold text-[#111827]">Pendaftaran Online Dibuka</div>
                    <div class="text-[11px] text-[#4B5563] leading-snug">
                      {{ pendaftaranDibuka ? "Warga bisa mendaftar dari halaman publik" : "Pendaftaran online ditutup sementara" }}
                    </div>
                  </div>
                </div>
                <div
                  class="relative w-11 h-6 rounded-full transition-colors flex-shrink-0"
                  :class="pendaftaranDibuka ? 'bg-primary' : 'bg-[#CBD5E1]'"
                  aria-hidden="true"
                >
                  <div
                    class="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
                    :class="pendaftaranDibuka ? 'translate-x-[22px]' : 'translate-x-0.5'"
                  />
                </div>
              </button>

              <p
                v-if="pendaftaranDibuka && status !== 'aktif'"
                class="text-xs text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-3 py-2 flex items-center gap-2"
              >
                <i class="fas fa-circle-info flex-shrink-0" aria-hidden="true" />
                <span>Pendaftaran hanya bisa diakses warga saat status lomba <strong>Aktif</strong>.</span>
              </p>

              <!-- Toggle: 3-fase -->
              <button
                type="button"
                role="switch"
                :aria-checked="faseEnabled"
                class="w-full flex items-center justify-between gap-3 p-3.5 border-2 rounded-xl text-left transition-colors"
                :class="faseEnabled ? 'border-primary bg-[#FFF5F5]' : 'bg-white border-[#E5E7EB] hover:border-primary/40'"
                @click="faseEnabled = !faseEnabled"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <div
                    class="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                    :class="faseEnabled ? 'bg-primary text-white' : 'bg-[#F3F4F6] text-[#4B5563]'"
                    aria-hidden="true"
                  >
                    <i class="fas fa-sitemap" />
                  </div>
                  <div class="min-w-0">
                    <div class="text-xs font-extrabold text-[#111827]">Tambah Babak Semi Final (3 Fase)</div>
                    <div class="text-[11px] text-[#4B5563] leading-snug">
                      {{ faseEnabled ? "Kualifikasi → Semi Final → Final" : "Default 2 fase: Kualifikasi → Final" }}
                    </div>
                  </div>
                </div>
                <div
                  class="relative w-11 h-6 rounded-full transition-colors flex-shrink-0"
                  :class="faseEnabled ? 'bg-primary' : 'bg-[#CBD5E1]'"
                  aria-hidden="true"
                >
                  <div
                    class="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
                    :class="faseEnabled ? 'translate-x-[22px]' : 'translate-x-0.5'"
                  />
                </div>
              </button>
            </div>
          </section>
        </div>

        <!-- Sticky validation alert right above footer (always visible!) -->
        <div
          v-if="err"
          role="alert"
          class="mx-4 sm:mx-6 mb-2 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl px-3.5 py-2.5 flex items-center gap-2 flex-shrink-0"
        >
          <i class="fas fa-triangle-exclamation flex-shrink-0" aria-hidden="true" />
          <span>{{ err }}</span>
        </div>

        <!-- Sticky footer -->
        <div class="px-4 sm:px-6 py-3.5 border-t border-[#E5E7EB] flex items-center justify-between gap-2 flex-shrink-0 bg-[#F9FAFB]">
          <p class="text-[11px] text-[#4B5563] hidden sm:flex items-center gap-1">
            <i class="fas fa-circle-info text-[#6B7280]" aria-hidden="true" />
            <span>Field bertanda <span class="text-primary font-bold">*</span> wajib diisi</span>
          </p>
          <div class="flex gap-2 w-full sm:w-auto sm:ml-auto">
            <button
              type="button"
              class="btn btn-secondary btn-sm flex-1 sm:flex-initial"
              :disabled="saving"
              @click="emit('close')"
            >
              Batal
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm flex-1 sm:flex-initial"
              :disabled="saving"
              @click="submit"
            >
              <i v-if="saving" class="fas fa-spinner fa-spin" aria-hidden="true" />
              <i v-else class="fas fa-save" aria-hidden="true" />
              <span>{{ editing ? "Simpan" : "Tambah Lomba" }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
