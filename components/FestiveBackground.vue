<script setup lang="ts">
// FestiveBackground — subtle full-screen decorative backdrop behind all pages.
// Keeps decorative dots strictly along outer edges so centered cards & text stay
// crisp and uncluttered, with lightweight transforms and reduced-motion support.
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
    <div class="festive-dots" />

    <!-- Soft ambient corner blobs -->
    <span class="blob blob-1" />
    <span class="blob blob-2" />
    <span class="blob blob-3" />

    <!-- Subtle outer-margin festive accents (never overlapping center content) -->
    <svg class="confetti c-1" viewBox="0 0 24 24" width="18" height="18">
      <circle cx="12" cy="12" r="5" fill="#F59E0B" />
    </svg>
    <svg class="confetti c-2" viewBox="0 0 24 24" width="16" height="16">
      <rect x="4" y="4" width="14" height="14" rx="3" fill="#E11D1D" transform="rotate(20 12 12)" />
    </svg>
    <svg class="confetti c-3" viewBox="0 0 24 24" width="14" height="14">
      <polygon points="12,2 15,9 22,9 16,14 18,21 12,17 6,21 8,14 2,9 9,9" fill="#F18181" />
    </svg>
    <svg class="confetti c-4" viewBox="0 0 24 24" width="16" height="16">
      <polygon points="12,2 15,9 22,9 16,14 18,21 12,17 6,21 8,14 2,9 9,9" fill="#F59E0B" />
    </svg>
    <svg class="confetti c-5" viewBox="0 0 24 24" width="14" height="14">
      <rect x="4" y="4" width="14" height="14" rx="3" fill="#F18181" transform="rotate(-15 12 12)" />
    </svg>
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
    radial-gradient(ellipse at 12% 0%, rgba(255, 215, 0, 0.11) 0%, transparent 44%),
    radial-gradient(ellipse at 92% 8%, rgba(225, 29, 29, 0.06) 0%, transparent 48%),
    radial-gradient(ellipse at 50% 100%, rgba(247, 181, 181, 0.14) 0%, transparent 55%),
    linear-gradient(165deg, #FFFBF7 0%, #FDF6F6 42%, #FCEFEF 100%);
}

.festive-bg--admin .festive-gradient {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 10% 0%, rgba(219, 234, 254, 0.42) 0%, transparent 45%),
    radial-gradient(ellipse at 95% 4%, rgba(254, 215, 170, 0.22) 0%, transparent 48%),
    linear-gradient(165deg, #F8FAFC 0%, #F9FAFB 55%, #FDF5F5 100%);
}

.festive-dots {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(225, 29, 29, 0.035) 1px, transparent 1px);
  background-size: 24px 24px;
}

.blob {
  position: absolute;
  border-radius: 50%;
  opacity: 0.32;
  animation: bgBlobFloat 18s ease-in-out infinite;
}
.festive-bg--public .blob-1 {
  width: 280px; height: 280px;
  top: -90px; left: -80px;
  background: radial-gradient(circle, #FDE68A 0%, transparent 70%);
}
.festive-bg--public .blob-2 {
  width: 300px; height: 300px;
  top: 22%; right: -120px;
  background: radial-gradient(circle, #FECACA 0%, transparent 70%);
  animation-delay: -5s;
  animation-duration: 22s;
}
.festive-bg--public .blob-3 {
  width: 260px; height: 260px;
  bottom: -90px; left: -60px;
  background: radial-gradient(circle, #FDE2E2 0%, transparent 70%);
  animation-delay: -10s;
  animation-duration: 24s;
}

.festive-bg--admin .blob-1 {
  width: 260px; height: 260px;
  top: -90px; left: -70px;
  background: radial-gradient(circle, #DBEAFE 0%, transparent 70%);
}
.festive-bg--admin .blob-2 {
  width: 280px; height: 280px;
  top: 18%; right: -110px;
  background: radial-gradient(circle, #FCE5E5 0%, transparent 70%);
  animation-delay: -5s;
}
.festive-bg--admin .blob-3 {
  display: none;
}

@keyframes bgBlobFloat {
  0%, 100% { transform: translate(0, 0) scale(1); }
  50% { transform: translate(16px, -18px) scale(1.04); }
}

.confetti {
  position: absolute;
  opacity: 0.34;
  animation: bgConfettiSway 10s ease-in-out infinite;
}
.c-1 { top: 10%; left: 3%; animation-delay: 0s; }
.c-2 { top: 18%; right: 4%; animation-delay: -2s; animation-duration: 11s; }
.c-3 { top: 54%; left: 2.5%; animation-delay: -4s; animation-duration: 9.5s; }
.c-4 { bottom: 24%; right: 3.5%; animation-delay: -3s; animation-duration: 12s; }
.c-5 { bottom: 10%; left: 5%; animation-delay: -6s; animation-duration: 10.5s; }

@keyframes bgConfettiSway {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-10px) rotate(12deg); }
}

.festive-bg--admin .confetti {
  opacity: 0.2;
}
.festive-bg--admin .c-3,
.festive-bg--admin .c-5 {
  display: none;
}

@media (max-width: 640px) {
  .c-3, .c-5 { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .blob, .confetti { animation: none !important; }
}
</style>
