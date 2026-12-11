<script setup lang="ts">
// KatTag — renders a kategori badge with guaranteed WCAG AA text contrast
// regardless of DB-configured colorBg / colorText / colorBorder values.
import { computed } from "vue";
import { pickReadableText } from "~/utils/color";

const props = defineProps<{
  nama: string;
  colorBg?: string;
  colorText?: string;
  colorBorder?: string;
  size?: "sm" | "md";
  class?: string;
}>();

const badgeStyle = computed(() => {
  const bg = props.colorBg || "#EBF2EE";
  const text = pickReadableText(bg, props.colorText);
  const border = props.colorBorder || "#D6E2DC";
  return {
    background: bg,
    color: text,
    border: `1px solid ${border}`,
  };
});
</script>

<template>
  <span
    :class="[
      'inline-flex items-center rounded-full font-semibold whitespace-nowrap leading-tight',
      size === 'sm' ? 'text-[11px] px-2.5 py-0.5' : 'text-xs px-3 py-1',
      $props.class,
    ]"
    :style="badgeStyle"
  >
    {{ nama }}
  </span>
</template>
