<script setup lang="ts">
// Branded global error page with FestiveBackground and clear navigation back.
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
  <div class="min-h-screen flex items-center justify-center p-5 relative">
    <FestiveBackground variant="public" />
    <div class="card max-w-md w-full overflow-hidden shadow-lg border-[#F3D2D2]">
      <div
        class="px-6 py-6 text-center text-white"
        style="background: linear-gradient(145deg, #D91B1B 0%, #9D1010 100%)"
      >
        <div
          class="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mx-auto mb-3 text-2xl"
          aria-hidden="true"
        >
          <i class="fas" :class="is404 ? 'fa-compass' : 'fa-triangle-exclamation'" />
        </div>
        <div class="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 text-xs font-extrabold tracking-wide mb-2">
          Kode {{ props.error.statusCode }}
        </div>
        <h1 class="text-xl font-extrabold leading-tight">{{ friendlyTitle }}</h1>
      </div>
      <div class="p-6 text-center bg-white">
        <p class="text-sm text-[#4B5563] mb-6 leading-relaxed">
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
