<script setup lang="ts">
// Branded global error page in Zamrud Nusantara Edition.
const props = defineProps<{
  error: { statusCode: number; statusMessage?: string; message?: string };
}>();

const is404 = computed(() => props.error.statusCode === 404);
const friendlyTitle = computed(() =>
  is404.value ? "Halaman Tidak Ditemukan" : "Terjadi Gangguan"
);
const friendlyMessage = computed(
  () =>
    props.error.statusMessage ||
    props.error.message ||
    (is404.value
      ? "Halaman yang Anda cari mungkin sudah dipindahkan atau link-nya tidak valid."
      : "Mohon maaf, terjadi kesalahan pada server. Silakan coba kembali.")
);

const handleError = () => clearError({ redirect: "/" });
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-5 bg-[#F5F8F6]">
    <div class="card max-w-md w-full overflow-hidden shadow-md">
      <div class="px-6 py-7 text-center bg-[#0B4F3A] text-white">
        <div
          class="w-14 h-14 rounded-2xl bg-[#063325] border border-white/15 flex items-center justify-center mx-auto mb-3 text-2xl text-[#F4B63D]"
          aria-hidden="true"
        >
          <i class="fas" :class="is404 ? 'fa-compass' : 'fa-triangle-exclamation'" />
        </div>
        <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4B63D] text-[#11221C] text-xs font-semibold mb-2">
          Kode {{ props.error.statusCode }}
        </div>
        <h1 class="text-xl font-semibold tracking-tight leading-tight">{{ friendlyTitle }}</h1>
      </div>
      <div class="p-6 text-center bg-white">
        <p class="text-sm text-[#475B53] mb-6 leading-relaxed">
          {{ friendlyMessage }}
        </p>
        <button type="button" class="btn btn-primary w-full" @click="handleError">
          <i class="fas fa-house" aria-hidden="true" />
          <span>Kembali ke Beranda</span>
        </button>
      </div>
    </div>
  </div>
</template>
