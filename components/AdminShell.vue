<script setup lang="ts">
// AdminShell — shared responsive layout chrome for all /admin/* pages.
// Shares customized appName / kampungName via Nuxt useState so brand updates
// propagate across every admin page immediately.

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

// Avoid duplicating title as breadcrumb on top-level pages
const showBreadcrumb = computed(
  () => !!props.breadcrumb && props.breadcrumb.trim().toLowerCase() !== props.title.trim().toLowerCase()
);

const open = ref(false);

const NAV = [
  { href: "/admin", icon: "fa-house", label: "Dashboard" },
  { href: "/admin/lomba", icon: "fa-trophy", label: "Manajemen Lomba" },
  { href: "/admin/approval", icon: "fa-user-check", label: "Approval" },
  { href: "/admin/peserta", icon: "fa-users", label: "Peserta" },
  { href: "/admin/input-manual", icon: "fa-user-plus", label: "Input Manual" },
  { href: "/admin/pengaturan", icon: "fa-gear", label: "Pengaturan" },
];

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
  <div>
    <div :class="['sidebar-overlay', { active: open }]" @click="open = false" />

    <aside :class="['admin-sidebar', { open }]" aria-label="Navigasi Admin">
      <div class="p-4 pr-12 border-b border-[#EEF0F4] mb-3 relative">
        <button
          type="button"
          class="sidebar-close"
          aria-label="Tutup menu navigasi"
          @click="open = false"
        >
          <i class="fas fa-xmark" aria-hidden="true" />
        </button>
        <NuxtLink to="/admin" class="flex items-center gap-3 no-underline text-inherit" @click="open = false">
          <div class="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 ring-2 ring-primary-light shadow-sm bg-white">
            <img src="/logo.webp" alt="Logo IPPeKa" class="w-full h-full object-cover" />
          </div>
          <div class="min-w-0">
            <div class="font-extrabold text-[15px] text-[#111827] leading-tight truncate">{{ displayAppName }}</div>
            <div class="text-[11px] font-medium text-[#6B7280] truncate mt-0.5">{{ displayKampungName }}</div>
          </div>
        </NuxtLink>
      </div>

      <nav class="flex-1 py-1" aria-label="Menu utama">
        <div class="px-5 mb-2 text-[10px] font-extrabold uppercase tracking-wider text-[#6B7280]">
          Menu Panitia
        </div>
        <NuxtLink
          v-for="n in NAV"
          :key="n.href"
          :to="n.href"
          :aria-current="props.activeNav === n.href ? 'page' : undefined"
          :class="['sidebar-nav-item', { active: props.activeNav === n.href }]"
          @click="open = false"
        >
          <i :class="['fas', n.icon, 'w-5 text-center text-[15px] flex-shrink-0']" aria-hidden="true" />
          <span class="truncate">{{ n.label }}</span>
        </NuxtLink>
      </nav>

      <div class="p-3.5 border-t border-[#EEF0F4] space-y-2">
        <div class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#F9FAFB] border border-[#F1F5F9]">
          <div
            class="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center text-xs font-extrabold flex-shrink-0"
            aria-hidden="true"
          >
            A
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-xs font-bold text-[#111827] truncate">Admin Panitia</div>
            <div class="text-[10px] text-[#6B7280]">Sesi aktif</div>
          </div>
        </div>
        <button
          type="button"
          :disabled="loggingOut"
          class="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] transition-colors cursor-pointer disabled:opacity-50"
          @click="doLogout"
        >
          <i
            class="fas"
            :class="loggingOut ? 'fa-spinner fa-spin' : 'fa-right-from-bracket'"
            aria-hidden="true"
          />
          <span>{{ loggingOut ? "Keluar..." : "Keluar Admin" }}</span>
        </button>
      </div>
    </aside>

    <main class="admin-main">
      <header class="admin-topbar">
        <div class="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <button
            type="button"
            class="hamburger"
            aria-label="Buka menu navigasi"
            :aria-expanded="open"
            @click="open = !open"
          >
            <i class="fas fa-bars" aria-hidden="true" />
          </button>
          <NuxtLink
            v-if="backTo"
            :to="backTo"
            :aria-label="backLabel || 'Kembali'"
            :title="backLabel || 'Kembali'"
            class="w-9 h-9 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#374151] flex items-center justify-center flex-shrink-0 transition-colors"
          >
            <i class="fas fa-arrow-left text-xs" aria-hidden="true" />
          </NuxtLink>
          <div class="min-w-0 flex-1">
            <div
              v-if="showBreadcrumb"
              class="text-[11px] font-semibold text-[#6B7280] leading-tight truncate hidden sm:block"
            >
              {{ breadcrumb }}
            </div>
            <h1 class="font-extrabold text-[15px] sm:text-base text-[#111827] leading-tight truncate">
              {{ title }}
            </h1>
          </div>
        </div>
        <div class="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <NuxtLink
            to="/"
            class="btn btn-secondary btn-sm"
            aria-label="Lihat Halaman Publik"
            title="Lihat Halaman Publik"
          >
            <i class="fas fa-globe" aria-hidden="true" />
            <span class="hidden md:inline">Halaman Publik</span>
          </NuxtLink>
          <slot name="actions" />
        </div>
      </header>
      <div class="admin-content">
        <slot />
      </div>
    </main>
  </div>
</template>
