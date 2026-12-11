<script setup lang="ts">
// Admin login — Concept B Zamrud Nusantara Architectural Split Card (Desktop)
// & Deep Emerald Mobile Card, preserving password visibility toggle, autofocus, and inline/toast errors.
import { useNotify } from "~/composables/useNotify";

definePageMeta({ layout: false });
useHead({ title: "Login Admin — Lomba Kampung" });

const password = ref("");
const showPassword = ref(false);
const busy = ref(false);
const errorMsg = ref("");
const inputRef = ref<HTMLInputElement | null>(null);
const notify = useNotify();

onMounted(() => {
  nextTick(() => inputRef.value?.focus());
});

async function submit() {
  if (busy.value) return;
  errorMsg.value = "";
  if (!password.value.trim()) {
    errorMsg.value = "Password admin wajib diisi.";
    inputRef.value?.focus();
    return;
  }
  busy.value = true;
  try {
    await $fetch("/api/admin/login", {
      method: "POST",
      body: { password: password.value },
      credentials: "include",
    });
    const authState = useState<{ ok: boolean; checkedAt: number }>("admin:auth", () => ({
      ok: false,
      checkedAt: 0,
    }));
    authState.value = { ok: true, checkedAt: Date.now() };
    await navigateTo("/admin");
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string }; statusMessage?: string };
    const msg = err.data?.statusMessage || err.statusMessage || "Password salah atau login gagal.";
    errorMsg.value = msg;
    notify.error(msg);
    nextTick(() => inputRef.value?.select());
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#063325] flex items-center justify-center p-4 sm:p-6">
    <!-- Architectural Split Login Card (Desktop 2-col / Mobile stacked) -->
    <div class="w-full max-w-[920px] bg-white rounded-[24px] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
      <!-- Left Editorial Zamrud Capability Panel -->
      <div class="md:col-span-5 bg-[#0B4F3A] text-white p-7 sm:p-9 flex flex-col justify-between gap-6">
        <div class="space-y-5">
          <div class="flex items-center gap-3">
            <img
              src="/logo.webp"
              alt="Logo IPPeKa"
              width="44"
              height="44"
              class="w-11 h-11 rounded-full object-cover bg-white ring-2 ring-white/25 flex-shrink-0"
            />
            <div class="min-w-0">
              <div class="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#F4B63D]">
                Panel Panitia · HUT RI
              </div>
              <div class="text-sm font-semibold text-white truncate">IPEKA Kampung Kadu Jaya</div>
            </div>
          </div>

          <div class="space-y-2.5">
            <h1 class="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-tight text-white">
              Ruang Kendali Festival 17 Agustus
            </h1>
            <p class="text-sm text-[#D1FAE5] leading-relaxed">
              Verifikasi pendaftar online, catat kehadiran di lokasi, hingga umumkan podium juara secara langsung dalam satu pusat kendali modern.
            </p>
          </div>
        </div>

        <div class="hidden md:block rounded-2xl bg-[#063325] border border-white/10 p-4 space-y-2 text-xs text-[#D1FAE5]">
          <div class="flex items-center gap-2">
            <span class="text-[#F4B63D] font-semibold">01</span>
            <span>Approval massal &amp; input cepat meja panitia</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[#F4B63D] font-semibold">02</span>
            <span>Absensi 1-ketuk &amp; export Excel / PNG</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[#F4B63D] font-semibold">03</span>
            <span>Manajemen babak kualifikasi hingga podium final</span>
          </div>
        </div>
      </div>

      <!-- Right Crisp White Auth Form -->
      <div class="md:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center bg-white">
        <div class="mb-6">
          <div class="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#C8321A] mb-1.5">
            Autentikasi Admin
          </div>
          <h2 class="text-2xl font-semibold tracking-tight text-[#11221C]">
            Selamat Datang, Panitia IPEKA
          </h2>
          <p class="text-sm text-[#475B53] mt-1">
            Masukkan password panitia untuk mengakses dashboard perlombaan.
          </p>
        </div>

        <form class="space-y-4" @submit.prevent="submit">
          <div>
            <label for="admin-password" class="label">Password Admin</label>
            <div class="relative">
              <input
                id="admin-password"
                ref="inputRef"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                class="input pr-24"
                :class="errorMsg ? 'input-error' : ''"
                placeholder="Masukkan password admin"
                :disabled="busy"
                autocomplete="current-password"
                :aria-invalid="!!errorMsg"
                @input="errorMsg = ''"
              />
              <button
                type="button"
                class="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0B4F3A] hover:bg-[#E3F2EC] transition-colors cursor-pointer"
                :aria-label="showPassword ? 'Sembunyikan password' : 'Tampilkan password'"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>
          </div>

          <div
            v-if="errorMsg"
            role="alert"
            class="bg-[#FDF0EC] border border-[#F2C4B8] text-[#C8321A] text-xs font-semibold rounded-xl px-4 py-3 flex items-center gap-2"
          >
            <i class="fas fa-circle-exclamation flex-shrink-0" aria-hidden="true" />
            <span>{{ errorMsg }}</span>
          </div>

          <button type="submit" class="btn btn-primary btn-block py-3" :disabled="busy">
            <i class="fas" :class="busy ? 'fa-spinner fa-spin' : 'fa-right-to-bracket'" aria-hidden="true" />
            <span>{{ busy ? "Memproses..." : "Masuk ke Dashboard" }}</span>
          </button>
        </form>

        <div class="mt-6 pt-5 border-t border-[#EBF2EE] text-center">
          <NuxtLink
            to="/"
            class="text-xs font-semibold text-[#475B53] hover:text-[#0B4F3A] no-underline inline-flex items-center gap-1.5 px-3 py-2 rounded-full hover:bg-[#EBF2EE] transition-colors"
          >
            <i class="fas fa-arrow-left text-[10px]" aria-hidden="true" />
            <span>Kembali ke Portal Publik Warga</span>
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>
