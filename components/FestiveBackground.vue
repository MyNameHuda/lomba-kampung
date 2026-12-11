<script setup lang="ts">
// FestiveBackground — calm botanical Zamrud Nusantara backdrop (#F5F8F6) with
// ultra-subtle edge emerald/marigold ambient tints so cards & typography stay razor sharp.
withDefaults(
  defineProps<{
    variant?: "public" | "admin";
  }>(),
  { variant: "public" }
);
</script>

<template>
  <div :class="['festive-bg', `festive-bg--${variant}`]" aria-hidden="true">
    <div class="festive-gradient" />
  </div>
</template>

<style scoped>
.festive-bg {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}

.festive-bg--public .festive-gradient {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 10% 0%, rgba(11, 79, 58, 0.05) 0%, transparent 45%),
    radial-gradient(ellipse at 92% 6%, rgba(244, 182, 61, 0.07) 0%, transparent 45%),
    #F5F8F6;
}

.festive-bg--admin .festive-gradient {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 12% 0%, rgba(11, 79, 58, 0.04) 0%, transparent 42%),
    #F5F8F6;
}
</style>
