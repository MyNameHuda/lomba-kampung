<script setup lang="ts">
// KategoriModal — responsive, accessible create/edit kategori modal with live
// badge preview and plain-language configuration hints.
const props = defineProps<{ editing: any | null; saving?: boolean }>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "save", data: any): void;
}>();

const ICON_OPTIONS = [
  "fa-baby", "fa-child", "fa-child-dress", "fa-user",
  "fa-user-tie", "fa-person-dress", "fa-user-graduate", "fa-people-group",
  "fa-star", "fa-trophy", "fa-medal", "fa-crown",
];
const COLOR_PAIRS: Array<{ bg: string; text: string; border: string; label: string }> = [
  { bg: "#FCE0E0", text: "#9D1010", border: "#F18181", label: "Merah" },
  { bg: "#FDF2F8", text: "#9D174D", border: "#FBCFE8", label: "Pink" },
  { bg: "#EFF6FF", text: "#1E40AF", border: "#BFDBFE", label: "Biru" },
  { bg: "#FFFBEB", text: "#92400E", border: "#FDE68A", label: "Kuning" },
  { bg: "#F0FDF4", text: "#15803D", border: "#86EFAC", label: "Hijau" },
  { bg: "#FAF5FF", text: "#7C3AED", border: "#DDD6FE", label: "Ungu" },
  { bg: "#F3F4F6", text: "#374151", border: "#D1D5DB", label: "Abu" },
  { bg: "#FFF7ED", text: "#9A3412", border: "#FDBA74", label: "Oranye" },
];

const id = ref(props.editing?.id || "");
const nama = ref(props.editing?.nama || "");
const icon = ref(props.editing?.icon || "fa-user");
const min = ref(props.editing?.min ?? 0);
const max = ref(props.editing?.max ?? 99);
const urutan = ref(props.editing?.urutan ?? 0);
const autoAge = ref(props.editing?.autoAge ?? false);
const inputMode = ref<"button" | "field">(props.editing?.inputMode || "button");
const colorBg = ref(props.editing?.colorBg || "#FFFBEB");
const colorText = ref(props.editing?.colorText || "#92400E");
const colorBorder = ref(props.editing?.colorBorder || "#FDE68A");
const err = ref("");
const namaRef = ref<HTMLInputElement | null>(null);

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && !props.saving) emit("close");
}
onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  if (import.meta.client) document.body.style.overflow = "hidden";
  nextTick(() => namaRef.value?.focus());
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (import.meta.client) document.body.style.overflow = "";
});

function applyColor(c: (typeof COLOR_PAIRS)[number]) {
  colorBg.value = c.bg;
  colorText.value = c.text;
  colorBorder.value = c.border;
}

function submit() {
  if (props.saving) return;
  err.value = "";
  if (!nama.value.trim()) {
    err.value = "Nama kategori wajib diisi";
    namaRef.value?.focus();
    return;
  }
  const minVal = Number(min.value);
  const maxVal = Number(max.value);
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || minVal < 0 || maxVal < 0) {
    err.value = "Umur minimal dan maksimal harus berupa angka 0 atau lebih";
    return;
  }
  if (minVal > maxVal) {
    err.value = "Umur minimal tidak boleh lebih besar dari umur maksimal";
    return;
  }
  const payload: Record<string, unknown> = {
    nama: nama.value.trim(),
    icon: icon.value,
    min: minVal,
    max: maxVal,
    urutan: Number(urutan.value) || 0,
    autoAge: !!autoAge.value,
    inputMode: inputMode.value,
    colorBg: colorBg.value,
    colorText: colorText.value,
    colorBorder: colorBorder.value,
  };
  if (props.editing) {
    payload.id = id.value;
  }
  emit("save", payload);
}
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 bg-slate-900/55 backdrop-blur-[2px] z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kategori-modal-title"
      @click="!saving && emit('close')"
    >
      <div
        class="bg-white rounded-2xl max-w-[500px] w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl border border-[#E6E9EF]"
        @click.stop
      >
        <div class="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 flex-shrink-0 bg-gradient-to-r from-[#FFF5F5] to-white">
          <div class="min-w-0">
            <h3 id="kategori-modal-title" class="text-base font-extrabold text-[#111827]">
              {{ editing ? "Edit Kategori" : "Tambah Kategori Baru" }}
            </h3>
            <p class="text-xs text-[#4B5563]">Atur rentang umur, ikon, dan warna badge</p>
          </div>
          <button
            type="button"
            :disabled="saving"
            aria-label="Tutup modal"
            class="w-9 h-9 rounded-xl bg-white border border-[#E5E7EB] text-[#4B5563] flex items-center justify-center hover:bg-[#F3F4F6] hover:text-[#111827] flex-shrink-0 disabled:opacity-45"
            @click="emit('close')"
          >
            <i class="fas fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div class="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          <!-- Live badge preview -->
          <div class="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-[#4B5563]">Pratinjau Badge</span>
            <span
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
              :style="{ background: colorBg, color: colorText, borderColor: colorBorder }"
            >
              <i :class="['fas', icon, 'text-[11px]']" aria-hidden="true" />
              <span>{{ nama.trim() || "Nama Kategori" }}</span>
            </span>
          </div>

          <div
            v-if="editing"
            class="bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-xs text-[#4B5563] flex items-center justify-between gap-2"
          >
            <span><strong class="text-[#1F2937]">ID:</strong> <code class="text-[#111827]">{{ id }}</code></span>
            <span class="text-[11px] text-[#6B7280]">ID tetap (tidak bisa diubah)</span>
          </div>

          <div>
            <label for="km-nama" class="label">
              Nama Kategori <span class="text-primary">*</span>
            </label>
            <input
              id="km-nama"
              ref="namaRef"
              v-model="nama"
              class="input"
              placeholder="Contoh: Balita, Remaja, Ibu-Ibu"
            />
          </div>

          <div>
            <span class="label">Ikon Kategori</span>
            <div class="grid grid-cols-6 gap-1.5">
              <button
                v-for="i in ICON_OPTIONS"
                :key="i"
                type="button"
                :aria-label="`Pilih ikon ${i.replace('fa-', '')}`"
                :aria-pressed="icon === i"
                class="h-10 border-2 rounded-lg flex items-center justify-center text-sm transition-all"
                :class="icon === i ? 'bg-primary-light border-primary text-primary' : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:border-primary/40'"
                @click="icon = i"
              >
                <i :class="['fas', i]" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="km-min" class="label">Umur Min</label>
                <input id="km-min" v-model.number="min" type="number" min="0" max="999" class="input" />
              </div>
              <div>
                <label for="km-max" class="label">Umur Max</label>
                <input id="km-max" v-model.number="max" type="number" min="0" max="999" class="input" />
              </div>
            </div>
            <p class="text-[11px] text-[#6B7280] mt-1">
              Isi <strong>999</strong> pada Umur Max untuk rentang tanpa batas atas (contoh: 18+ tahun).
            </p>
          </div>

          <div>
            <span class="label">Mode Input Umur di Form Daftar</span>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                :aria-pressed="inputMode === 'button'"
                class="p-3 border-2 rounded-xl text-left transition-all"
                :class="inputMode === 'button' ? 'border-primary bg-[#FFF5F5]' : 'border-[#E5E7EB] bg-white hover:border-primary/40'"
                @click="inputMode = 'button'"
              >
                <div class="flex items-center gap-1.5 mb-0.5">
                  <i class="fas fa-grip-horizontal text-xs" :class="inputMode === 'button' ? 'text-primary' : 'text-[#6B7280]'" aria-hidden="true" />
                  <strong class="text-xs text-[#111827]">Tombol Angka</strong>
                </div>
                <p class="text-[11px] text-[#4B5563] leading-snug">Cocok untuk rentang pendek (mis. 2–5 th)</p>
              </button>
              <button
                type="button"
                :aria-pressed="inputMode === 'field'"
                class="p-3 border-2 rounded-xl text-left transition-all"
                :class="inputMode === 'field' ? 'border-primary bg-[#FFF5F5]' : 'border-[#E5E7EB] bg-white hover:border-primary/40'"
                @click="inputMode = 'field'"
              >
                <div class="flex items-center gap-1.5 mb-0.5">
                  <i class="fas fa-keyboard text-xs" :class="inputMode === 'field' ? 'text-primary' : 'text-[#6B7280]'" aria-hidden="true" />
                  <strong class="text-xs text-[#111827]">Ketik Sendiri</strong>
                </div>
                <p class="text-[11px] text-[#4B5563] leading-snug">Cocok untuk rentang lebar (mis. 18+ th)</p>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="km-urutan" class="label">Urutan Tampil</label>
              <input id="km-urutan" v-model.number="urutan" type="number" min="0" class="input" />
            </div>
            <div>
              <span class="label">Umur Otomatis</span>
              <label class="flex items-start gap-2.5 min-h-[42px] px-3 py-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] cursor-pointer">
                <input v-model="autoAge" type="checkbox" class="accent-primary w-4 h-4 mt-0.5 flex-shrink-0" />
                <span class="text-xs text-[#374151] leading-snug">Otomatis pakai umur min tanpa menanyakan umur (mis. Ibu-Ibu)</span>
              </label>
            </div>
          </div>

          <div>
            <span class="label">Warna Badge</span>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="c in COLOR_PAIRS"
                :key="c.label"
                type="button"
                :aria-pressed="colorBg === c.bg"
                class="py-2 px-1.5 border-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all"
                :class="colorBg === c.bg ? 'border-primary shadow-sm ring-2 ring-primary/15' : 'border-transparent'"
                :style="{ background: c.bg, color: c.text, borderColor: colorBg === c.bg ? '#E11D1D' : c.border }"
                @click="applyColor(c)"
              >
                <i v-if="colorBg === c.bg" class="fas fa-check text-[10px]" aria-hidden="true" />
                <span>{{ c.label }}</span>
              </button>
            </div>
          </div>
        </div>

        <div
          v-if="err"
          role="alert"
          class="mx-4 sm:mx-5 mb-2 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl px-3.5 py-2.5 flex items-center gap-2 flex-shrink-0"
        >
          <i class="fas fa-triangle-exclamation flex-shrink-0" aria-hidden="true" />
          <span>{{ err }}</span>
        </div>

        <div class="px-4 sm:px-5 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex gap-2 justify-end flex-shrink-0">
          <button type="button" class="btn btn-secondary btn-sm" :disabled="saving" @click="emit('close')">Batal</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="submit">
            <i v-if="saving" class="fas fa-spinner fa-spin" aria-hidden="true" />
            <span>Simpan Kategori</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
