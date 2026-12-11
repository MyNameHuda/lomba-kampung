<script setup lang="ts">
// AdminShell — Concept B Zamrud Nusantara Edition.
// Desktop: Emerald Top Command Rail with dark-emerald capsule nav & Marigold Bright active tab.
// Mobile (<lg): Compact Emerald top bar, Zamrud Slide-Over Drawer, & sticky 4-tab Bottom Nav Bar.
// Shares customized appName / kampungName via Nuxt useState so brand updates propagate instantly.

const props = defineProps<{
  title: string;
  breadcrumb?: string;
  backTo?: string;
  backLabel?: string;
  activeNav: string;
  appName?: string;
  kampungName?: string;
}>();

const brand = useState<{ appName: string; kampungName: string }>("admin:brand", () => ({
  appName: "Lomba Kampung",
  kampungName: "Kampung Kadu Jaya",
}));

watchEffect(() => {
  if (props.appName) brand.value.appName = props.appName;
  if (props.kampungName) brand.value.kampungName = props.kampungName;
});

const displayAppName = computed(() => props.appName || brand.value.appName);
const displayKampungName = computed(() => props.kampungName || brand.value.kampungName);

const showBreadcrumb = computed(
  () => !!props.breadcrumb && props.breadcrumb.trim().toLowerCase() !== props.title.trim().toLowerCase()
);

const open = ref(false);

const NAV = [
  { href: "/admin", icon: "fa-house", label: "Dashboard", shortLabel: "Dashboard" },
  { href: "/admin/lomba", icon: "fa-trophy", label: "Manajemen Lomba", shortLabel: "Lomba" },
  { href: "/admin/approval", icon: "fa-user-check", label: "Approval Pendaftar", shortLabel: "Approval" },
  { href: "/admin/peserta", icon: "fa-users", label: "Daftar Peserta", shortLabel: "Peserta" },
  { href: "/admin/input-manual", icon: "fa-user-plus", label: "Input Manual", shortLabel: "Input Manual" },
  { href: "/admin/pengaturan", icon: "fa-gear", label: "Pengaturan", shortLabel: "Pengaturan" },
];

const BOTTOM_NAV = NAV.slice(0, 4);

watch(open, (isOpen) => {
  if (import.meta.client) {
    document.body.style.overflow = isOpen ? "hidden" : "";
  }
});

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && open.value) open.value = false;
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (import.meta.client) document.body.style.overflow = "";
});

const loggingOut = ref(false);
async function doLogout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    await $fetch("/api/admin/logout", { method: "POST", credentials: "include" });
  } catch {
    // Still clear client cache and redirect to login
  } finally {
    const authState = useState<{ ok: boolean; checkedAt: number }>("admin:auth", () => ({
      ok: false,
      checkedAt: 0,
    }));
    authState.value = { ok: false, checkedAt: 0 };
    clearNuxtData();
    loggingOut.value = false;
  }
  await navigateTo("/admin/login");
}
</script>

<template>
  <div class="admin-shell">
    <!-- Mobile Slide-Over Backdrop Scrim -->
    <div :class="['sidebar-overlay lg:hidden', { active: open }]" @click="open = false" />

    <!-- Mobile Zamrud Slide-Over Navigation Drawer -->
    <aside :class="['admin-drawer lg:hidden', { open }]" aria-label="Navigasi Admin Mobile">
      <div class="p-5 flex items-center justify-between gap-3 border-b border-white/15">
        <NuxtLink to="/admin" class="flex items-center gap-3 min-w-0 no-underline text-white" @click="open = false">
          <img
            src="/logo.webp"
            alt="Logo IPPeKa"
            width="36"
            height="36"
            class="w-9 h-9 rounded-full object-cover bg-white ring-1 ring-white/25 flex-shrink-0"
          />
          <div class="min-w-0">
            <div class="font-semibold text-sm text-white leading-tight truncate">{{ displayAppName }}</div>
            <div class="text-[11px] text-[#D1FAE5] truncate">{{ displayKampungName }}</div>
          </div>
        </NuxtLink>
        <button
          type="button"
          class="px-3 py-1.5 rounded-full bg-[#063325] text-white text-xs font-semibold border border-white/15 cursor-pointer flex-shrink-0"
          aria-label="Tutup menu navigasi"
          @click="open = false"
        >
          Tutup
        </button>
      </div>

      <nav class="flex-1 p-4 space-y-1.5" aria-label="Menu utama panitia">
        <div class="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#D1FAE5]">
          Navigasi Utama Panitia
        </div>
        <NuxtLink
          v-for="n in NAV"
          :key="n.href"
          :to="n.href"
          :aria-current="props.activeNav === n.href ? 'page' : undefined"
          :class="['drawer-nav-item', { active: props.activeNav === n.href }]"
          @click="open = false"
        >
          <i :class="['fas', n.icon, 'w-5 text-center text-sm flex-shrink-0']" aria-hidden="true" />
          <span class="truncate">{{ n.label }}</span>
        </NuxtLink>
      </nav>

      <div class="p-4 border-t border-white/15 space-y-2">
        <NuxtLink
          to="/"
          class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-white bg-[#063325] border border-white/20 hover:bg-[#04241a] no-underline transition-colors"
          @click="open = false"
        >
          <span>Buka Portal Publik</span>
          <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
        </NuxtLink>
        <button
          type="button"
          :disabled="loggingOut"
          class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-white bg-[#C8321A] hover:bg-[#9A2411] transition-colors cursor-pointer disabled:opacity-50"
          @click="doLogout"
        >
          <i
            class="fas"
            :class="loggingOut ? 'fa-spinner fa-spin' : 'fa-right-from-bracket'"
            aria-hidden="true"
          />
          <span>{{ loggingOut ? "Keluar..." : "Keluar Sesi Panitia" }}</span>
        </button>
      </div>
    </aside>

    <!-- Emerald Top Command Rail (Desktop & Mobile App Bar) -->
    <header class="admin-rail">
      <div class="admin-rail-inner">
        <!-- Mobile Left: Menu or Back -->
        <div class="flex items-center gap-2 lg:hidden">
          <NuxtLink
            v-if="backTo"
            :to="backTo"
            :aria-label="backLabel || 'Kembali'"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#063325] border border-white/20 text-white text-xs font-semibold no-underline flex-shrink-0"
          >
            <i class="fas fa-arrow-left text-[10px]" aria-hidden="true" />
            <span>Kembali</span>
          </NuxtLink>
          <button
            v-else
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#063325] border border-white/20 text-white text-xs font-semibold cursor-pointer flex-shrink-0"
            aria-label="Buka menu navigasi"
            :aria-expanded="open"
            @click="open = !open"
          >
            <i class="fas fa-bars text-[11px]" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>

        <!-- Mobile Center Title -->
        <div class="lg:hidden font-semibold text-[15px] tracking-tight text-white truncate text-center flex-1 min-w-0">
          {{ title }}
        </div>

        <!-- Mobile Right: Portal Publik -->
        <NuxtLink
          to="/"
          class="lg:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#063325] text-[#D1FAE5] hover:text-white text-xs font-semibold no-underline flex-shrink-0"
          title="Lihat Portal Publik"
          aria-label="Lihat Portal Publik"
        >
          <span>Publik</span>
          <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
        </NuxtLink>

        <!-- Desktop Left: Brand Lockup -->
        <NuxtLink to="/admin" class="hidden lg:flex items-center gap-2.5 no-underline text-white flex-shrink-0">
          <img
            src="/logo.webp"
            alt="Logo IPPeKa"
            width="36"
            height="36"
            class="w-9 h-9 rounded-full object-cover bg-white ring-1 ring-white/25 flex-shrink-0"
          />
          <div class="leading-tight">
            <div class="font-semibold text-[15px] tracking-tight text-white">{{ displayAppName }} · Panitia</div>
            <div class="text-[11px] text-[#D1FAE5]">{{ displayKampungName }}</div>
          </div>
        </NuxtLink>

        <!-- Desktop Center: Dark Emerald Nav Capsule -->
        <nav class="hidden lg:inline-flex admin-rail-pills" aria-label="Navigasi utama panitia">
          <NuxtLink
            v-for="n in NAV"
            :key="n.href"
            :to="n.href"
            :aria-current="props.activeNav === n.href ? 'page' : undefined"
            :class="['admin-rail-link', { active: props.activeNav === n.href }]"
          >
            <span>{{ n.shortLabel }}</span>
          </NuxtLink>
        </nav>

        <!-- Desktop Right: Portal Publik + Logout -->
        <div class="hidden lg:flex items-center gap-2 flex-shrink-0">
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#063325] border border-white/20 text-white hover:bg-[#04241a] text-xs font-semibold no-underline transition-colors"
            title="Lihat Halaman Publik"
          >
            <span>Portal Publik</span>
            <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
          </NuxtLink>
          <button
            type="button"
            :disabled="loggingOut"
            class="w-9 h-9 rounded-full bg-[#063325] border border-white/20 text-[#D1FAE5] hover:bg-[#C8321A] hover:border-[#C8321A] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            title="Keluar Admin"
            aria-label="Keluar Admin"
            @click="doLogout"
          >
            <i
              class="fas text-xs"
              :class="loggingOut ? 'fa-spinner fa-spin' : 'fa-right-from-bracket'"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </header>

    <!-- Main Workspace Content -->
    <main class="admin-content">
      <!-- Page Title & Actions Sub-Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div class="flex items-center gap-3 min-w-0">
          <NuxtLink
            v-if="backTo"
            :to="backTo"
            :aria-label="backLabel || 'Kembali'"
            :title="backLabel || 'Kembali'"
            class="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D6E2DC] bg-white hover:bg-[#EBF2EE] text-[#475B53] text-xs font-semibold no-underline flex-shrink-0 transition-colors"
          >
            <i class="fas fa-arrow-left text-[10px]" aria-hidden="true" />
            <span>{{ breadcrumb || "Kembali" }}</span>
          </NuxtLink>
          <div class="min-w-0">
            <div
              v-if="showBreadcrumb && !backTo"
              class="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F3A] mb-0.5 truncate"
            >
              {{ breadcrumb }}
            </div>
            <h1 class="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#11221C] leading-tight truncate">
              {{ title }}
            </h1>
          </div>
        </div>

        <div v-if="$slots.actions" class="flex items-center gap-2 flex-wrap flex-shrink-0">
          <slot name="actions" />
        </div>
      </div>

      <slot />
    </main>

    <!-- Mobile Sticky 4-Tab Bottom Navigation Bar -->
    <nav class="admin-bottom-nav lg:hidden" aria-label="Navigasi cepat bawah">
      <NuxtLink
        v-for="n in BOTTOM_NAV"
        :key="n.href"
        :to="n.href"
        :aria-current="props.activeNav === n.href ? 'page' : undefined"
        :class="['admin-bottom-tab', { active: props.activeNav === n.href }]"
      >
        <i :class="['fas', n.icon, 'text-xs']" aria-hidden="true" />
        <span class="truncate">{{ n.shortLabel }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>
