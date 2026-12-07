<script setup lang="ts">
// Reusable error & retry card so public and admin pages never disguise API
// failures as misleading empty states.
withDefaults(
  defineProps<{
    title?: string;
    message?: string;
    retrying?: boolean;
  }>(),
  {
    title: "Gagal Memuat Data",
    message: "Terjadi gangguan koneksi saat mengambil data. Silakan coba lagi.",
    retrying: false,
  }
);

defineEmits<{
  retry: [];
}>();
</script>

<template>
  <div
    role="alert"
    class="bg-white border border-red-200 rounded-xl p-6 sm:p-8 text-center shadow-sm max-w-md mx-auto my-6"
  >
    <div
      class="w-12 h-12 rounded-xl bg-red-50 text-primary flex items-center justify-center mx-auto mb-3 text-xl"
      aria-hidden="true"
    >
      <i class="fas fa-triangle-exclamation" />
    </div>
    <h2 class="text-base font-extrabold text-[#1F2937] mb-1">{{ title }}</h2>
    <p class="text-sm text-[#4B5563] mb-4 leading-relaxed">{{ message }}</p>
    <button
      type="button"
      class="btn btn-primary btn-sm"
      :disabled="retrying"
      @click="$emit('retry')"
    >
      <i class="fas" :class="retrying ? 'fa-spinner fa-spin' : 'fa-rotate-right'" aria-hidden="true" />
      <span>{{ retrying ? "Memuat ulang..." : "Coba Lagi" }}</span>
    </button>
  </div>
</template>
