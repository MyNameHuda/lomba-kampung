<script setup lang="ts">
// Admin dashboard — Concept B Zamrud Nusantara Edition.
// Preserves all live stats, clickable KPI cards, Export Excel, Input Manual,
// Recent Pendaftar desktop table + mobile cards, and Per Lomba directory.
import AdminShell from "~/components/AdminShell.vue";
import DownloadExcelButton from "~/components/DownloadExcelButton.vue";
import { timeAgo, shortNomor } from "~/utils/format";

useHead({ title: "Dashboard — Admin" });

const { data, pending, error, refresh } = await useFetch<{
  cfg: { appName: string; kampungName: string; tahunAktif: string } | null;
  stats: { lombaAktif: number; totalPendaftar: number; pending: number; disetujui: number; ditolak: number; hadir: number };
  recent: Array<{ id: number; nama: string; status: string; createdAt: number; nomor: string; lombaId: number }>;
  lombaWithCount: Array<{ id: number; nama: string; emoji: string; status: string; count: number }>;
}>("/api/admin/dashboard", { credentials: "include" });

const stats = computed(() => data.value?.stats);
const recent = computed(() => data.value?.recent ?? []);
const lombaWithCount = computed(() => data.value?.lombaWithCount ?? []);

const appName = computed(() => data.value?.cfg?.appName || "Lomba Kampung");
const kampungName = computed(() => data.value?.cfg?.kampungName || "Kampung Kadu Jaya");
const tahunAktif = computed(() => data.value?.cfg?.tahunAktif || "");

const greetingDate = computed(() =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date())
);

const disetujuiPct = computed(() => {
  if (!stats.value || stats.value.totalPendaftar === 0) return 0;
  return Math.round((stats.value.disetujui / stats.value.totalPendaftar) * 100);
});
const hadirPct = computed(() => {
  if (!stats.value || stats.value.disetujui === 0) return 0;
  return Math.round((stats.value.hadir / stats.value.disetujui) * 100);
});

const lombaMap = computed(() => new Map(lombaWithCount.value.map((l) => [l.id, l] as const)));
const lombaById = (id: number) => lombaMap.value.get(id);

const STATUS_TEXT: Record<string, string> = {
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  pending: "Pending",
};

function recentLink(p: { status: string; lombaId: number }) {
  if (p.status === "pending") return `/admin/approval?lomba=${p.lombaId}`;
  return `/admin/peserta/${p.lombaId}`;
}
</script>

<template>
  <AdminShell
    title="Halo, Admin Panitia IPEKA"
    :breadcrumb="`${greetingDate}${tahunAktif ? ` · ${tahunAktif}` : ''}`"
    active-nav="/admin"
    :app-name="appName"
    :kampung-name="kampungName"
  >
    <template #actions>
      <DownloadExcelButton variant="btn-secondary" size="sm" label="Export Excel" />
      <NuxtLink to="/admin/input-manual" class="btn btn-emerald btn-sm no-underline">
        <i class="fas fa-user-plus text-[11px]" aria-hidden="true" />
        <span>Input Manual</span>
      </NuxtLink>
      <NuxtLink to="/admin/lomba" class="btn btn-primary btn-sm no-underline">
        <i class="fas fa-plus text-[11px]" aria-hidden="true" />
        <span>Kelola Lomba</span>
      </NuxtLink>
    </template>

    <StateError
      v-if="error"
      title="Gagal Memuat Dashboard"
      message="Data ringkasan tidak dapat dimuat. Silakan coba lagi."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <!-- Pending / Rejected Marigold Attention Banner -->
      <div
        v-if="stats && (stats.pending > 0 || stats.ditolak > 0)"
        class="alert-row mb-5"
        role="status"
      >
        <i class="fas fa-bell" aria-hidden="true" />
        <div class="flex-1 text-xs sm:text-sm">
          <template v-if="stats.pending > 0">
            <strong class="text-[#9A5804]">{{ stats.pending }} pendaftar baru</strong> menunggu approval
          </template>
          <template v-if="stats.pending > 0 && stats.ditolak > 0"> · </template>
          <template v-if="stats.ditolak > 0">
            <strong>{{ stats.ditolak }}</strong> pendaftaran ditolak
          </template>
          <div class="text-xs text-[#475B53] mt-0.5 hidden sm:block">
            Peserta yang disetujui akan langsung muncul di daftar lomba publik warga.
          </div>
        </div>
        <NuxtLink v-if="stats.pending > 0" to="/admin/approval" class="alert-link">
          <span>Review Antrean</span>
          <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
        </NuxtLink>
      </div>

      <!-- 4-Column Tinted Bento KPI Grid (Concept B Signature) -->
      <div v-if="stats" class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
        <NuxtLink to="/admin/peserta" class="stat-card info stat-card-clickable flex-col items-start gap-2">
          <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5A6E66]">
            Total Pendaftar
          </div>
          <div class="text-3xl font-semibold tracking-tight text-[#11221C] tabular-nums leading-none">
            {{ stats.totalPendaftar }}
          </div>
          <div class="text-xs font-medium text-[#0E6B74]">
            Dari {{ lombaWithCount.length }} cabang lomba ({{ stats.lombaAktif }} aktif)
          </div>
        </NuxtLink>

        <NuxtLink to="/admin/peserta" class="stat-card success stat-card-clickable flex-col items-start gap-2">
          <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0B4F3A]">
            Disetujui Panitia
          </div>
          <div class="text-3xl font-semibold tracking-tight text-[#0B4F3A] tabular-nums leading-none">
            {{ stats.disetujui }}
          </div>
          <div class="text-xs text-[#475B53]">
            {{ disetujuiPct }}% dari total pendaftar
          </div>
        </NuxtLink>

        <NuxtLink to="/admin/peserta" class="stat-card primary stat-card-clickable flex-col items-start gap-2">
          <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#C8321A]">
            Hadir di Lapangan
          </div>
          <div class="text-3xl font-semibold tracking-tight text-[#C8321A] tabular-nums leading-none">
            {{ stats.hadir }}
          </div>
          <div class="text-xs text-[#475B53]">
            {{ hadirPct }}% tingkat kehadiran ulang
          </div>
        </NuxtLink>

        <NuxtLink to="/admin/approval" class="stat-card warning stat-card-clickable flex-col items-start gap-2">
          <div class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#9A5804]">
            Menunggu Approval
          </div>
          <div class="text-3xl font-semibold tracking-tight text-[#9A5804] tabular-nums leading-none">
            {{ stats.pending }}
          </div>
          <div class="text-xs text-[#475B53]">
            {{ stats.ditolak > 0 ? `${stats.ditolak} ditolak · ` : "" }}Antrean verifikasi terbuka
          </div>
        </NuxtLink>
      </div>

      <!-- Quick Action Strip -->
      <div class="mb-6">
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          <NuxtLink to="/admin/lomba" class="quick-tile success">
            <div class="qicon text-[#0B4F3A]" aria-hidden="true"><i class="fas fa-trophy" /></div>
            <div class="qlbl">Kelola Lomba</div>
          </NuxtLink>
          <NuxtLink to="/admin/approval" class="quick-tile warn">
            <div class="qicon text-[#9A5804]" aria-hidden="true"><i class="fas fa-user-check" /></div>
            <div class="qlbl">Approval ({{ stats?.pending ?? 0 }})</div>
          </NuxtLink>
          <NuxtLink to="/admin/peserta" class="quick-tile info">
            <div class="qicon text-[#0E6B74]" aria-hidden="true"><i class="fas fa-users" /></div>
            <div class="qlbl">Daftar Peserta</div>
          </NuxtLink>
          <NuxtLink to="/admin/input-manual" class="quick-tile !bg-[#FDF0EC] !border-[#F2C4B8]">
            <div class="qicon text-[#C8321A]" aria-hidden="true"><i class="fas fa-user-plus" /></div>
            <div class="qlbl">Input Manual</div>
          </NuxtLink>
          <DownloadExcelButton variant="tile" label="Export Excel" />
        </div>
      </div>

      <!-- Bottom Split: Recent Pendaftar (2 cols) + Partisipasi Per Lomba (1 col) -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="lg:col-span-2">
          <div class="card">
            <div class="px-5 py-4 bg-[#EBF2EE] border-b border-[#D6E2DC] flex items-center justify-between gap-2">
              <h2 class="text-[15px] font-semibold text-[#11221C]">Pendaftar Terbaru</h2>
              <NuxtLink
                v-if="recent.length > 0"
                to="/admin/peserta"
                class="text-xs text-[#0B4F3A] font-semibold hover:underline inline-flex items-center gap-1 no-underline"
              >
                <span>Lihat Semua Peserta</span>
                <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
              </NuxtLink>
            </div>

            <div v-if="recent.length === 0" class="p-10 text-center text-[#475B53]">
              <i class="fas fa-user-plus text-4xl text-[#D6E2DC] mb-2 block" aria-hidden="true" />
              <strong class="block text-[#11221C]">Belum ada pendaftar</strong>
              <p class="text-xs mt-1">Bagikan halaman publik atau gunakan Input Manual untuk menambahkan peserta.</p>
            </div>

            <template v-else>
              <!-- Desktop table -->
              <div class="hidden md:block overflow-x-auto">
                <table class="admin-table">
                  <thead>
                    <tr>
                      <th>Nomor</th>
                      <th>Nama Peserta</th>
                      <th>Cabang Lomba</th>
                      <th>Status</th>
                      <th>Waktu</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="p in recent"
                      :key="p.id"
                      class="cursor-pointer"
                      @click="navigateTo(recentLink(p))"
                    >
                      <td class="font-mono text-xs text-[#0B4F3A] font-semibold" :title="p.nomor">
                        {{ shortNomor(p.nomor) }}
                      </td>
                      <td class="font-semibold text-[#11221C]">{{ p.nama }}</td>
                      <td class="text-xs">
                        <span v-if="lombaById(p.lombaId)" class="inline-flex items-center gap-1.5">
                          <span aria-hidden="true">{{ lombaById(p.lombaId)!.emoji }}</span>
                          <span class="text-[#475B53] truncate max-w-[180px] inline-block align-middle">
                            {{ lombaById(p.lombaId)!.nama }}
                          </span>
                        </span>
                        <span v-else class="text-[#5A6E66]">—</span>
                      </td>
                      <td>
                        <span
                          :class="[
                            'status-badge',
                            p.status === 'disetujui'
                              ? 'status-approved'
                              : p.status === 'ditolak'
                                ? 'status-rejected'
                                : 'status-pending',
                          ]"
                        >
                          <i class="fas fa-circle text-[6px]" aria-hidden="true" />
                          <span>{{ STATUS_TEXT[p.status] || p.status }}</span>
                        </span>
                      </td>
                      <td class="text-xs text-[#5A6E66] whitespace-nowrap">
                        {{ timeAgo(new Date(p.createdAt * 1000).toISOString()) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- Mobile card list -->
              <div class="md:hidden p-3 space-y-2.5 bg-[#F5F8F6]/50">
                <NuxtLink
                  v-for="p in recent"
                  :key="p.id"
                  :to="recentLink(p)"
                  class="recent-card"
                  :aria-label="`Lihat pendaftar ${p.nama}, ${STATUS_TEXT[p.status] || p.status}`"
                >
                  <div class="recent-card-head">
                    <span class="recent-card-nomor" :title="p.nomor">{{ shortNomor(p.nomor) }}</span>
                    <span
                      :class="[
                        'status-badge',
                        p.status === 'disetujui'
                          ? 'status-approved'
                          : p.status === 'ditolak'
                            ? 'status-rejected'
                            : 'status-pending',
                      ]"
                    >
                      <i class="fas fa-circle text-[6px]" aria-hidden="true" />
                      <span>{{ STATUS_TEXT[p.status] || p.status }}</span>
                    </span>
                  </div>
                  <div class="recent-card-name">{{ p.nama }}</div>
                  <div v-if="lombaById(p.lombaId)" class="recent-card-lomba">
                    <span aria-hidden="true">{{ lombaById(p.lombaId)!.emoji }}</span>
                    <span class="recent-card-lomba-name">{{ lombaById(p.lombaId)!.nama }}</span>
                  </div>
                  <div class="recent-card-foot">
                    <span>
                      <i class="far fa-clock text-[10px]" aria-hidden="true" />
                      {{ timeAgo(new Date(p.createdAt * 1000).toISOString()) }}
                    </span>
                    <i class="fas fa-chevron-right text-[#5A6E66] text-[10px]" aria-hidden="true" />
                  </div>
                </NuxtLink>
              </div>
            </template>
          </div>
        </div>

        <!-- Partisipasi Per Lomba -->
        <div>
          <div class="card">
            <div class="px-5 py-4 bg-[#EBF2EE] border-b border-[#D6E2DC] flex items-center justify-between gap-2">
              <h2 class="text-[15px] font-semibold text-[#11221C]">Partisipasi Per Lomba</h2>
              <NuxtLink
                to="/admin/lomba"
                class="text-xs text-[#0B4F3A] font-semibold hover:underline inline-flex items-center gap-1 no-underline"
              >
                <span>Kelola</span>
                <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
              </NuxtLink>
            </div>
            <div v-if="lombaWithCount.length === 0" class="p-6 text-center text-[#475B53] text-xs">
              <i class="fas fa-trophy text-3xl text-[#D6E2DC] mb-2 block" aria-hidden="true" />
              Belum ada lomba.
              <NuxtLink to="/admin/lomba" class="text-[#0B4F3A] underline font-semibold block mt-1.5">
                Buat lomba pertama
              </NuxtLink>
            </div>
            <div v-else class="p-3.5 space-y-2.5">
              <NuxtLink
                v-for="l in lombaWithCount"
                :key="l.id"
                :to="`/admin/peserta/${l.id}`"
                class="lomba-mini-card"
              >
                <div class="lomba-mini-emoji" aria-hidden="true">{{ l.emoji }}</div>
                <div class="flex-1 min-w-0">
                  <div class="text-xs font-semibold text-[#11221C] truncate leading-tight">{{ l.nama }}</div>
                  <div :class="['lomba-mini-status', `lomba-mini-status-${l.status}`]">
                    <i class="fas fa-circle text-[5px]" aria-hidden="true" />
                    <span>{{ l.status }}</span>
                  </div>
                </div>
                <div class="text-right flex-shrink-0">
                  <div class="text-base font-semibold text-[#11221C] leading-none tabular-nums">{{ l.count }}</div>
                  <div class="text-[10px] font-semibold text-[#5A6E66] uppercase tracking-wide mt-0.5">peserta</div>
                </div>
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </template>
  </AdminShell>
</template>
