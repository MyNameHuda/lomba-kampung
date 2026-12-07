<script setup lang="ts">
// Admin login — single clean background layer, password visibility toggle,
// autofocus, and clear inline + toast error feedback.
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
  <div class="min-h-screen flex items-center justify-center p-4 sm:p-6">
    <div class="w-full max-w-[420px] bg-white rounded-2xl shadow-xl overflow-hidden border border-[#E6E9EF]">
      <!-- Branded crimson header -->
      <div class="detail-hero py-7 px-6 text-center">
        <div class="detail-hero-content">
          <div class="w-20 h-20 mx-auto rounded-2xl overflow-hidden ring-4 ring-white/30 shadow-lg mb-3.5 bg-white">
            <img src="/logo.webp" alt="Logo IPPeKa" width="80" height="80" class="w-full h-full object-cover" />
          </div>
          <div class="hero-pill mb-2">
            <i class="fas fa-shield-halved text-[#FDE047]" aria-hidden="true" />
            <span>Panel Panitia</span>
          </div>
          <h1 class="text-2xl font-extrabold tracking-tight drop-shadow-sm mb-1">Login Admin</h1>
          <p class="text-xs sm:text-sm text-white/90 font-medium">
            Masuk untuk mengelola perlombaan 17 Agustus
          </p>
        </div>
      </div>

      <div class="p-6 sm:p-7">
        <form class="space-y-4" @submit.prevent="submit">
          <div>
            <label for="admin-password" class="label">Password Admin</label>
            <div class="relative">
              <input
                id="admin-password"
                ref="inputRef"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                class="input pr-11"
                :class="errorMsg ? 'input-error' : ''"
                placeholder="Masukkan password admin"
                :disabled="busy"
                autocomplete="current-password"
                :aria-invalid="!!errorMsg"
                @input="errorMsg = ''"
              />
              <button
                type="button"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] flex items-center justify-center transition-colors"
                :aria-label="showPassword ? 'Sembunyikan password' : 'Tampilkan password'"
                @click="showPassword = !showPassword"
              >
                <i class="fas" :class="showPassword ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            v-if="errorMsg"
            role="alert"
            class="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold rounded-xl px-3.5 py-2.5 flex items-center gap-2"
          >
            <i class="fas fa-circle-exclamation flex-shrink-0" aria-hidden="true" />
            <span>{{ errorMsg }}</span>
          </div>

          <button type="submit" class="btn btn-primary btn-block" :disabled="busy">
            <i class="fas" :class="busy ? 'fa-spinner fa-spin' : 'fa-right-to-bracket'" aria-hidden="true" />
            <span>{{ busy ? "Memproses..." : "Masuk ke Dashboard" }}</span>
          </button>
        </form>

        <div class="mt-5 pt-4 border-t border-[#F3F4F6] text-center">
          <NuxtLink
            to="/"
            class="text-xs font-semibold text-[#4B5563] hover:text-primary no-underline inline-flex items-center gap-1.5 px-3 py-2 rounded-lg hover:bg-[#FFF5F5] transition-colors"
          >
            <i class="fas fa-arrow-left text-[11px]" aria-hidden="true" />
            <span>Kembali ke Halaman Publik</span>
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>
