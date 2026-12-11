<script setup lang="ts">
// Admin Pengaturan — 5 tabs with ?tab= deep-linking, synced sidebar brand,
// password visibility toggles, safe backup/reset copy, and error retry.
import AdminShell from "~/components/AdminShell.vue";
import { useNotify } from "~/composables/useNotify";
import { pickReadableText } from "~/utils/color";

useHead({ title: "Pengaturan — Admin" });

const route = useRoute();
const router = useRouter();
const notify = useNotify();

const { data, pending, error, refresh } = await useFetch<any>("/api/admin/pengaturan-data", {
  credentials: "include",
});

const cfg = computed(() => data.value?.cfg);
const kats = ref<any[]>(data.value?.kats ?? []);

type TabKey = "data" | "kategori" | "password" | "profil" | "tentang";
const VALID_TABS: TabKey[] = ["data", "kategori", "password", "profil", "tentang"];
const initialTab = VALID_TABS.includes(route.query.tab as TabKey) ? (route.query.tab as TabKey) : "data";
const activeTab = ref<TabKey>(initialTab);

function switchTab(t: TabKey) {
  activeTab.value = t;
  router.replace({ query: { ...route.query, tab: t } });
}

// =================== Tab: Profil ===================
const profilForm = ref({ appName: "", kampungName: "", tahunAktif: "" });
const savingProfil = ref(false);

function syncFromData() {
  if (data.value?.kats) kats.value = data.value.kats;
  if (cfg.value) {
    profilForm.value = {
      appName: cfg.value.appName || "",
      kampungName: cfg.value.kampungName || "",
      tahunAktif: cfg.value.tahunAktif || "",
    };
  }
}
syncFromData();
watch(data, syncFromData);

async function saveProfil() {
  if (savingProfil.value) return;
  savingProfil.value = true;
  try {
    await $fetch("/api/admin/settings", { method: "PATCH", body: profilForm.value, credentials: "include" });
    notify.success("Profil aplikasi berhasil disimpan");
    await refresh();
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menyimpan profil");
  } finally {
    savingProfil.value = false;
  }
}

// =================== Tab: Password ===================
const pwdForm = ref({ currentPassword: "", newPassword: "", confirm: "" });
const showPwd = ref({ current: false, next: false, confirm: false, reset: false });
const savingPwd = ref(false);

const pwdTooShort = computed(
  () => pwdForm.value.newPassword.length > 0 && pwdForm.value.newPassword.length < 8
);
const pwdMismatch = computed(
  () => pwdForm.value.confirm.length > 0 && pwdForm.value.newPassword !== pwdForm.value.confirm
);

async function changePassword() {
  if (savingPwd.value) return;
  if (!pwdForm.value.currentPassword) {
    notify.error("Password lama wajib diisi");
    return;
  }
  if (pwdForm.value.newPassword.length < 8) {
    notify.error("Password baru minimal 8 karakter");
    return;
  }
  if (pwdForm.value.newPassword !== pwdForm.value.confirm) {
    notify.error("Konfirmasi password baru tidak sama");
    return;
  }
  savingPwd.value = true;
  try {
    await $fetch("/api/admin/password", {
      method: "PATCH",
      body: { currentPassword: pwdForm.value.currentPassword, newPassword: pwdForm.value.newPassword },
      credentials: "include",
    });
    notify.success("Password berhasil diubah — sesi perangkat lain otomatis dicabut");
    pwdForm.value = { currentPassword: "", newPassword: "", confirm: "" };
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal mengubah password");
  } finally {
    savingPwd.value = false;
  }
}

// =================== Tab: Kategori ===================
const editingKat = ref<any | null>(null);
const creatingKat = ref(false);
const savingKat = ref(false);
const deletingKatId = ref<string | null>(null);

function openCreateKat() {
  editingKat.value = null;
  creatingKat.value = true;
}
function openEditKat(k: any) {
  editingKat.value = k;
  creatingKat.value = false;
}
function closeKat() {
  if (savingKat.value) return;
  creatingKat.value = false;
  editingKat.value = null;
}

async function saveKat(formData: any) {
  if (savingKat.value) return;
  savingKat.value = true;
  try {
    const res: any = await $fetch("/api/admin/kategori", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    const wasNew = !formData?.id;
    notify.success(wasNew ? `Kategori dibuat (ID: ${res?.id ?? "?"})` : "Kategori berhasil disimpan");
    savingKat.value = false;
    closeKat();
    await refresh();
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menyimpan kategori");
  } finally {
    savingKat.value = false;
  }
}

async function deleteKat(k: any) {
  if (deletingKatId.value) return;
  const ok = await notify.confirm({
    title: "Hapus Kategori",
    message: `Hapus kategori "${k.nama}"?\n\nKategori yang masih dipakai peserta atau lomba tidak dapat dihapus.`,
    variant: "danger",
    confirmText: "Hapus",
  });
  if (!ok) return;
  deletingKatId.value = k.id;
  try {
    await $fetch(`/api/admin/kategori/${k.id}`, { method: "DELETE", credentials: "include" });
    notify.success(`Kategori "${k.nama}" dihapus`);
    await refresh();
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal menghapus kategori");
  } finally {
    deletingKatId.value = null;
  }
}

// =================== Tab: Data ===================
const resetting = ref(false);
const downloadingBackup = ref(false);
const resetPassword = ref("");

async function downloadBackup() {
  if (downloadingBackup.value) return;
  downloadingBackup.value = true;
  try {
    const res = await fetch("/api/admin/backup", { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new Error(res.status === 401 ? "Sesi admin habis. Silakan login ulang." : `HTTP ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lomba-kampung-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1000);
    notify.success("File backup JSON mulai diunduh");
  } catch (e: any) {
    notify.error(e?.message || "Gagal mengunduh backup");
  } finally {
    downloadingBackup.value = false;
  }
}

async function doReset() {
  if (resetting.value) return;
  if (!resetPassword.value) {
    notify.warning("Masukkan password admin untuk konfirmasi reset");
    return;
  }
  const ok = await notify.confirm({
    title: "Reset Semua Data Lomba & Pendaftar",
    message: "PERINGATAN! Semua lomba dan data pendaftar akan dihapus permanen (kategori tetap dipertahankan). Tindakan ini tidak bisa dibatalkan.",
    confirmText: "Ya, Reset Semua",
    variant: "danger",
  });
  if (!ok) return;
  resetting.value = true;
  try {
    await $fetch("/api/admin/reset", {
      method: "POST",
      body: { confirm: true, currentPassword: resetPassword.value, keepKategori: true },
      credentials: "include",
    });
    resetPassword.value = "";
    notify.success("Data lomba & pendaftar berhasil direset. Kategori tetap dipertahankan.");
    await refresh();
  } catch (e: any) {
    notify.error(e?.data?.statusMessage || "Gagal mereset data");
  } finally {
    resetting.value = false;
  }
}

const TABS: Array<{ k: TabKey; l: string; i: string }> = [
  { k: "data", l: "Data & Backup", i: "fa-database" },
  { k: "kategori", l: "Kategori", i: "fa-tags" },
  { k: "password", l: "Password", i: "fa-key" },
  { k: "profil", l: "Profil", i: "fa-circle-user" },
  { k: "tentang", l: "Tentang", i: "fa-circle-info" },
];
</script>

<template>
  <AdminShell
    title="Pengaturan"
    active-nav="/admin/pengaturan"
    :app-name="cfg?.appName"
    :kampung-name="cfg?.kampungName"
  >
    <StateError
      v-if="error"
      title="Gagal Memuat Pengaturan"
      message="Data pengaturan tidak dapat dimuat saat ini."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <!-- Accessible Zamrud Capsule Tabs -->
      <div
        role="tablist"
        aria-label="Menu pengaturan"
        class="flex gap-2 mb-5 overflow-x-auto no-scrollbar pb-1"
      >
        <button
          v-for="t in TABS"
          :key="t.k"
          type="button"
          role="tab"
          :aria-selected="activeTab === t.k"
          class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-all min-h-[38px]"
          :class="
            activeTab === t.k
              ? 'bg-[#0B4F3A] border-[#0B4F3A] text-white shadow-sm'
              : 'bg-white border-[#D6E2DC] text-[#475B53] hover:border-[#0B4F3A] hover:text-[#0B4F3A]'
          "
          @click="switchTab(t.k)"
        >
          <i :class="['fas', t.i]" aria-hidden="true" />
          <span>{{ t.l }}</span>
        </button>
      </div>

      <!-- ==================== Tab: Data & Backup ==================== -->
      <div v-if="activeTab === 'data'" class="space-y-4 max-w-[680px]">
        <div class="card p-5 sm:p-6">
          <div class="flex items-start gap-3.5 mb-4">
            <div class="w-10 h-10 rounded-xl bg-[#E3F2EC] text-[#0B4F3A] flex items-center justify-center flex-shrink-0" aria-hidden="true">
              <i class="fas fa-database" />
            </div>
            <div class="flex-1 min-w-0">
              <h2 class="text-sm font-semibold text-[#11221C] mb-1">
                Backup Data (Arsip JSON)
              </h2>
              <p class="text-xs text-[#475B53] leading-relaxed">
                Unduh salinan arsip seluruh data (pengaturan, kategori, daftar lomba, dan seluruh pendaftar) dalam format JSON untuk penyimpanan lokal panitia.
              </p>
            </div>
          </div>
          <button type="button" class="btn btn-emerald btn-sm" :disabled="downloadingBackup" @click="downloadBackup">
            <i class="fas" :class="downloadingBackup ? 'fa-spinner fa-spin' : 'fa-download'" aria-hidden="true" />
            <span>{{ downloadingBackup ? "Menyiapkan..." : "Download Backup JSON" }}</span>
          </button>
        </div>

        <div class="card p-5 sm:p-6 bg-[#FDF0EC]/60 border-[#F2C4B8] border-l-4 border-l-[#C8321A]">
          <h2 class="text-sm font-semibold mb-1.5 flex items-center gap-2 text-[#C8321A]">
            <i class="fas fa-triangle-exclamation" aria-hidden="true" />
            <span>Reset Data Tahunan (Danger Zone)</span>
          </h2>
          <p class="text-xs text-[#475B53] leading-relaxed mb-4">
            <strong class="text-[#C8321A]">PERINGATAN:</strong> Fitur ini menghapus permanen seluruh <strong>lomba dan pendaftar</strong> (kategori tetap disimpan) — gunakan hanya saat memulai musim lomba tahun baru setelah membuat backup.
          </p>
          <div class="max-w-[360px] mb-3.5">
            <label for="reset-pwd" class="label text-xs">Konfirmasi Password Admin</label>
            <div class="relative">
              <input
                id="reset-pwd"
                v-model="resetPassword"
                :type="showPwd.reset ? 'text' : 'password'"
                class="input pr-10 bg-white"
                placeholder="Masukkan password admin..."
                autocomplete="current-password"
              />
              <button
                type="button"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-[#475B53] hover:bg-[#EBF2EE] flex items-center justify-center"
                :aria-label="showPwd.reset ? 'Sembunyikan password' : 'Tampilkan password'"
                @click="showPwd.reset = !showPwd.reset"
              >
                <i class="fas text-xs" :class="showPwd.reset ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
              </button>
            </div>
          </div>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            :disabled="resetting || !resetPassword"
            @click="doReset"
          >
            <i class="fas" :class="resetting ? 'fa-spinner fa-spin' : 'fa-trash'" aria-hidden="true" />
            <span>{{ resetting ? "Mereset..." : "Reset Semua Data" }}</span>
          </button>
        </div>
      </div>

      <!-- ==================== Tab: Kategori ==================== -->
      <div v-if="activeTab === 'kategori'" class="max-w-[760px]">
        <div class="flex items-center justify-between gap-2 mb-4">
          <p class="text-xs font-semibold text-[#475B53]">{{ kats.length }} kategori terdaftar</p>
          <button type="button" class="btn btn-primary btn-sm" @click="openCreateKat">
            <i class="fas fa-plus" aria-hidden="true" />
            <span>Tambah Kategori</span>
          </button>
        </div>

        <div v-if="kats.length === 0" class="card p-10 text-center text-[#475B53]">
          <i class="fas fa-tags text-3xl text-[#B8CBC1] mb-2 block" aria-hidden="true" />
          <strong class="block text-[#11221C] mb-1">Belum ada kategori</strong>
          <p class="text-xs mb-4">Buat kategori usia peserta terlebih dahulu agar bisa dipilih saat membuat lomba.</p>
          <button type="button" class="btn btn-primary btn-sm" @click="openCreateKat">
            <i class="fas fa-plus" aria-hidden="true" /> Buat Kategori Pertama
          </button>
        </div>

        <div v-else class="space-y-2.5">
          <div v-for="k in kats" :key="k.id" class="card p-4 flex items-center gap-3.5 hover:border-[#0B4F3A]/50 transition-colors">
            <div
              class="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border"
              :style="{
                background: k.colorBg,
                color: pickReadableText(k.colorBg, k.colorText),
                borderColor: k.colorBorder || '#D6E2DC',
              }"
              aria-hidden="true"
            >
              <i :class="['fas', k.icon]" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="font-semibold text-sm text-[#11221C] truncate">{{ k.nama }}</div>
              <div class="text-xs text-[#475B53] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>{{ k.max >= 999 ? `${k.min}+` : `${k.min}–${k.max}` }} tahun</span>
                <span class="text-[#B8CBC1]">·</span>
                <span>Urutan {{ k.urutan }}</span>
                <span class="text-[#B8CBC1]">·</span>
                <span class="px-2 py-0.5 rounded-full bg-[#EBF2EE] text-[#475B53] text-[10.5px] font-semibold">
                  {{ k.autoAge ? "Umur otomatis" : k.inputMode === "field" ? "Ketik umur" : "Tombol umur" }}
                </span>
              </div>
            </div>
            <div class="row-actions flex-shrink-0">
              <button
                type="button"
                class="icon-action"
                title="Edit kategori"
                :aria-label="`Edit kategori ${k.nama}`"
                @click="openEditKat(k)"
              >
                <i class="fas fa-pen text-xs" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="icon-action danger"
                title="Hapus kategori"
                :aria-label="`Hapus kategori ${k.nama}`"
                :disabled="deletingKatId === k.id"
                @click="deleteKat(k)"
              >
                <i class="fas text-xs" :class="deletingKatId === k.id ? 'fa-spinner fa-spin' : 'fa-trash'" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        <KategoriModal
          v-if="creatingKat || editingKat"
          :editing="editingKat"
          :saving="savingKat"
          @close="closeKat"
          @save="saveKat"
        />
      </div>

      <!-- ==================== Tab: Password ==================== -->
      <div v-if="activeTab === 'password'" class="card p-5 sm:p-6 max-w-[520px]">
        <h2 class="text-sm font-semibold text-[#11221C] mb-1 flex items-center gap-2">
          <i class="fas fa-key text-[#0B4F3A]" aria-hidden="true" />
          <span>Ubah Password Admin</span>
        </h2>
        <p class="text-xs text-[#475B53] mb-4 leading-relaxed">
          Gunakan minimal 8 karakter. Setelah password diubah, sesi login admin di perangkat lain akan otomatis dikeluarkan demi keamanan.
        </p>
        <form class="space-y-3.5" @submit.prevent="changePassword">
          <div>
            <label for="pwd-current" class="label">Password Lama</label>
            <div class="relative">
              <input
                id="pwd-current"
                v-model="pwdForm.currentPassword"
                :type="showPwd.current ? 'text' : 'password'"
                class="input pr-10"
                placeholder="Masukkan password saat ini"
                autocomplete="current-password"
              />
              <button
                type="button"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-[#475B53] hover:bg-[#EBF2EE] flex items-center justify-center"
                :aria-label="showPwd.current ? 'Sembunyikan' : 'Tampilkan'"
                @click="showPwd.current = !showPwd.current"
              >
                <i class="fas text-xs" :class="showPwd.current ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div>
            <label for="pwd-new" class="label">Password Baru</label>
            <div class="relative">
              <input
                id="pwd-new"
                v-model="pwdForm.newPassword"
                :type="showPwd.next ? 'text' : 'password'"
                class="input pr-10"
                :class="pwdTooShort ? 'input-error' : ''"
                placeholder="Minimal 8 karakter"
                autocomplete="new-password"
              />
              <button
                type="button"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-[#475B53] hover:bg-[#EBF2EE] flex items-center justify-center"
                :aria-label="showPwd.next ? 'Sembunyikan' : 'Tampilkan'"
                @click="showPwd.next = !showPwd.next"
              >
                <i class="fas text-xs" :class="showPwd.next ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
              </button>
            </div>
            <p v-if="pwdTooShort" class="field-hint is-error">Password baru minimal 8 karakter</p>
          </div>
          <div>
            <label for="pwd-confirm" class="label">Konfirmasi Password Baru</label>
            <div class="relative">
              <input
                id="pwd-confirm"
                v-model="pwdForm.confirm"
                :type="showPwd.confirm ? 'text' : 'password'"
                class="input pr-10"
                :class="pwdMismatch ? 'input-error' : ''"
                placeholder="Ulangi password baru"
                autocomplete="new-password"
              />
              <button
                type="button"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-[#475B53] hover:bg-[#EBF2EE] flex items-center justify-center"
                :aria-label="showPwd.confirm ? 'Sembunyikan' : 'Tampilkan'"
                @click="showPwd.confirm = !showPwd.confirm"
              >
                <i class="fas text-xs" :class="showPwd.confirm ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
              </button>
            </div>
            <p v-if="pwdMismatch" class="field-hint is-error">Konfirmasi password tidak cocok</p>
          </div>
          <button
            type="submit"
            class="btn btn-primary btn-sm"
            :disabled="savingPwd || !pwdForm.currentPassword || pwdForm.newPassword.length < 8 || pwdForm.newPassword !== pwdForm.confirm"
          >
            <i class="fas" :class="savingPwd ? 'fa-spinner fa-spin' : 'fa-key'" aria-hidden="true" />
            <span>{{ savingPwd ? "Menyimpan..." : "Simpan Password Baru" }}</span>
          </button>
        </form>
      </div>

      <!-- ==================== Tab: Profil ==================== -->
      <div v-if="activeTab === 'profil'" class="card p-5 sm:p-6 max-w-[520px]">
        <h2 class="text-sm font-semibold text-[#11221C] mb-1 flex items-center gap-2">
          <i class="fas fa-circle-user text-[#0B4F3A]" aria-hidden="true" />
          <span>Profil Acara &amp; Kampung</span>
        </h2>
        <p class="text-xs text-[#475B53] mb-4">
          Informasi ini tampil pada header, banner utama publik, dan kartu bukti pendaftaran warga.
        </p>
        <form class="space-y-3.5" @submit.prevent="saveProfil">
          <div>
            <label for="prof-app" class="label">Nama Aplikasi / Panitia</label>
            <input id="prof-app" v-model="profilForm.appName" class="input" placeholder="Contoh: Lomba Kampung" />
          </div>
          <div>
            <label for="prof-kampung" class="label">Nama Kampung / Wilayah</label>
            <input id="prof-kampung" v-model="profilForm.kampungName" class="input" placeholder="Contoh: Kampung Kadu Jaya" />
          </div>
          <div>
            <label for="prof-tahun" class="label">Label Tahun / Edisi HUT RI</label>
            <input id="prof-tahun" v-model="profilForm.tahunAktif" class="input" placeholder="Contoh: HUT RI ke-81 (2026)" />
          </div>
          <button type="submit" class="btn btn-emerald btn-sm" :disabled="savingProfil">
            <i class="fas" :class="savingProfil ? 'fa-spinner fa-spin' : 'fa-save'" aria-hidden="true" />
            <span>{{ savingProfil ? "Menyimpan..." : "Simpan Profil" }}</span>
          </button>
        </form>
      </div>

      <!-- ==================== Tab: Tentang ==================== -->
      <div v-if="activeTab === 'tentang'" class="card p-5 sm:p-6 max-w-[680px]">
        <h2 class="text-sm font-semibold text-[#11221C] mb-3 flex items-center gap-2">
          <i class="fas fa-circle-info text-[#0B4F3A]" aria-hidden="true" />
          <span>Tentang Aplikasi</span>
        </h2>
        <div class="space-y-3.5 text-sm text-[#475B53] leading-relaxed">
          <p>
            <strong class="text-[#11221C]">{{ cfg?.appName || "Lomba Kampung" }}</strong> adalah sistem manajemen perlombaan 17 Agustus untuk memudahkan panitia kampung mengelola seluruh rangkaian acara dari pendaftaran warga hingga pengumuman juara.
          </p>
          <div class="bg-[#F5F8F6] border border-[#D6E2DC] rounded-2xl p-4 text-xs">
            <div class="font-semibold text-[#11221C] mb-2">Fitur Utama Panitia:</div>
            <ul class="list-disc pl-5 space-y-1 text-[#475B53]">
              <li>Pendaftaran warga secara online tanpa login beserta kartu peserta PNG</li>
              <li>Antrean verifikasi (approval) dan input manual peserta di lokasi</li>
              <li>Absensi kehadiran peserta dan export daftar peserta ke Excel / PNG</li>
              <li>Sistem penentuan babak Kualifikasi, Semi Final, Final, dan Juara 1–3</li>
              <li>Arsip backup data JSON dan pengaturan profil kampung</li>
            </ul>
          </div>
          <div class="text-xs text-[#5A6E66] text-center pt-1">
            Dirancang khusus untuk memeriahkan Hari Kemerdekaan RI — Merdeka!
          </div>
        </div>
      </div>
    </template>
  </AdminShell>
</template>
