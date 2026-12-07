<script setup lang="ts">
// Crisp inline SVG Indonesian flag (Merah Putih) — avoids Windows' plain "ID"
// fallback when rendering the 🇮🇩 flag emoji.
withDefaults(
  defineProps<{
    size?: "sm" | "md";
  }>(),
  { size: "sm" }
);
</script>

<template>
  <svg
    :class="size === 'md' ? 'w-5 h-3.5' : 'w-4 h-3'"
    class="inline-block rounded-[2px] flex-shrink-0 shadow-[0_0_0_1px_rgba(0,0,0,0.12)]"
    viewBox="0 0 24 16"
    aria-hidden="true"
  >
    <rect width="24" height="8" fill="#E11D1D" />
    <rect y="8" width="24" height="8" fill="#FFFFFF" />
  </svg>
</template>
