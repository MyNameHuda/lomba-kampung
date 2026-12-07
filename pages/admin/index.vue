<script setup lang="ts">
// Admin dashboard — refined KPI cards, mobile-safe mini stats, clickable desktop
// & mobile recent activity, accurate status routing, and error/retry support.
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
    title="Dashboard"
    active-nav="/admin"
    :app-name="appName"
    :kampung-name="kampungName"
  >
    <StateError
      v-if="error"
      title="Gagal Memuat Dashboard"
      message="Data ringkasan tidak dapat dimuat. Silakan coba lagi."
      :retrying="pending"
      @retry="() => refresh()"
    />

    <template v-else>
      <!-- Welcome Header -->
      <div class="mb-5 flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 class="text-lg sm:text-xl font-extrabold text-[#111827] leading-tight">
            Halo, Admin Panitia
          </h2>
          <p class="text-xs text-[#4B5563] mt-0.5">{{ greetingDate }}</p>
        </div>
        <span
          v-if="tahunAktif"
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-bold"
        >
          <IndonesiaFlag />
          <span>{{ tahunAktif }}</span>
        </span>
      </div>

      <!-- Pending / Rejected Attention Banner -->
      <div
        v-if="stats && (stats.pending > 0 || stats.ditolak > 0)"
        class="alert-row mb-5"
        role="status"
      >
        <i class="fas fa-bell" aria-hidden="true" />
        <div class="flex-1 text-xs sm:text-sm">
          <template v-if="stats.pending > 0">
            <strong>{{ stats.pending }} pendaftar</strong> menunggu approval
          </template>
          <template v-if="stats.pending > 0 && stats.ditolak > 0"> · </template>
          <template v-if="stats.ditolak > 0">
            <strong>{{ stats.ditolak }}</strong> total ditolak
          </template>
        </div>
        <NuxtLink v-if="stats.pending > 0" to="/admin/approval" class="alert-link">
          <span>Review</span>
          <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
        </NuxtLink>
      </div>

      <!-- Primary KPI Grid -->
      <div v-if="stats" class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-4">
        <NuxtLink to="/admin/peserta" class="stat-card info stat-card-clickable group">
          <div class="icon" aria-hidden="true"><i class="fas fa-users" /></div>
          <div class="flex-1 min-w-0">
            <div class="label !mb-0.5">Total Pendaftar</div>
            <div class="value tabular-nums text-[#111827]">{{ stats.totalPendaftar }}</div>
            <div class="sublabel !text-[#4B5563]">dari {{ lombaWithCount.length }} lomba</div>
          </div>
          <i class="fas fa-chevron-right text-xs text-[#CBD5E1] group-hover:text-primary transition-colors" aria-hidden="true" />
        </NuxtLink>
        <NuxtLink to="/admin/peserta" class="stat-card success stat-card-clickable group">
          <div class="icon" aria-hidden="true"><i class="fas fa-check" /></div>
          <div class="flex-1 min-w-0">
            <div class="label !mb-0.5">Disetujui</div>
            <div class="value tabular-nums text-[#111827]">{{ stats.disetujui }}</div>
            <div class="sublabel !text-[#4B5563]">{{ disetujuiPct }}% dari total</div>
          </div>
          <i class="fas fa-chevron-right text-xs text-[#CBD5E1] group-hover:text-primary transition-colors" aria-hidden="true" />
        </NuxtLink>
        <NuxtLink to="/admin/peserta" class="stat-card primary stat-card-clickable group">
          <div class="icon" aria-hidden="true"><i class="fas fa-user-check" /></div>
          <div class="flex-1 min-w-0">
            <div class="label !mb-0.5">Hadir</div>
            <div class="value tabular-nums text-[#111827]">{{ stats.hadir }}</div>
            <div class="sublabel !text-[#4B5563]">{{ hadirPct }}% dari disetujui</div>
          </div>
          <i class="fas fa-chevron-right text-xs text-[#CBD5E1] group-hover:text-primary transition-colors" aria-hidden="true" />
        </NuxtLink>
      </div>

      <!-- Secondary Stats (mobile-safe stacked layout <sm) -->
      <div v-if="stats" class="grid grid-cols-3 gap-2.5 sm:gap-3 mb-6">
        <NuxtLink to="/admin/lomba" class="stat-mini flex-col sm:flex-row text-center sm:text-left !p-3 sm:!p-3.5">
          <i class="fas fa-trophy !text-[#15803D]" aria-hidden="true" />
          <div class="min-w-0">
            <div class="stat-mini-label !text-[#4B5563]">Lomba Aktif</div>
            <div class="stat-mini-value tabular-nums">{{ stats.lombaAktif }}</div>
          </div>
        </NuxtLink>
        <NuxtLink
          to="/admin/approval"
          :class="[
            'stat-mini flex-col sm:flex-row text-center sm:text-left !p-3 sm:!p-3.5',
            stats.pending > 0 ? '!bg-[#FFFBEB] !border-[#FCD34D]' : '',
          ]"
        >
          <i class="fas fa-hourglass-half" :class="stats.pending > 0 ? '!text-[#B45309]' : ''" aria-hidden="true" />
          <div class="min-w-0">
            <div class="stat-mini-label !text-[#4B5563]">Pending</div>
            <div class="stat-mini-value tabular-nums" :class="stats.pending > 0 ? '!text-[#92400E]' : ''">
              {{ stats.pending }}
            </div>
          </div>
        </NuxtLink>
        <div
          :class="[
            'stat-mini flex-col sm:flex-row text-center sm:text-left !p-3 sm:!p-3.5 !cursor-default',
            stats.ditolak > 0 ? 'stat-mini-alert' : '',
          ]"
        >
          <i class="fas fa-circle-xmark" aria-hidden="true" />
          <div class="min-w-0">
            <div class="stat-mini-label !text-[#4B5563]">Ditolak</div>
            <div class="stat-mini-value tabular-nums">{{ stats.ditolak }}</div>
          </div>
        </div>
      </div>

      <!-- Aksi Cepat — unified semantic icons -->
      <div class="mb-6">
        <h3 class="text-sm font-extrabold mb-3 text-[#111827]">Aksi Cepat</h3>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          <NuxtLink to="/admin/lomba" class="quick-tile success">
            <div class="qicon text-[#15803D]" aria-hidden="true"><i class="fas fa-trophy" /></div>
            <div class="qlbl">Kelola Lomba</div>
          </NuxtLink>
          <NuxtLink to="/admin/approval" class="quick-tile warn">
            <div class="qicon text-[#B45309]" aria-hidden="true"><i class="fas fa-user-check" /></div>
            <div class="qlbl">Approval</div>
          </NuxtLink>
          <NuxtLink to="/admin/peserta" class="quick-tile info">
            <div class="qicon text-[#1E40AF]" aria-hidden="true"><i class="fas fa-users" /></div>
            <div class="qlbl">Daftar Peserta</div>
          </NuxtLink>
          <NuxtLink
            to="/admin/input-manual"
            class="quick-tile !bg-[#FFF5F5] !border-[#FECACA] hover:!border-primary"
          >
            <div class="qicon text-primary" aria-hidden="true"><i class="fas fa-user-plus" /></div>
            <div class="qlbl">Input Manual</div>
          </NuxtLink>
          <DownloadExcelButton variant="tile" label="Export Excel" />
        </div>
      </div>

      <!-- Bottom Split: Recent Pendaftar + Per Lomba -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="lg:col-span-2">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-extrabold text-[#111827]">Pendaftar Terbaru</h3>
            <NuxtLink
              v-if="recent.length > 0"
              to="/admin/peserta"
              class="text-xs text-primary font-bold hover:underline inline-flex items-center gap-1"
            >
              <span>Lihat semua</span>
              <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
            </NuxtLink>
          </div>

          <div v-if="recent.length === 0" class="card p-8 text-center text-[#4B5563]">
            <i class="fas fa-user-plus text-4xl text-[#CBD5E1] mb-2 block" aria-hidden="true" />
            <strong class="block text-[#111827]">Belum ada pendaftar</strong>
            <p class="text-xs mt-1">Bagikan halaman publik atau gunakan Input Manual untuk menambahkan peserta.</p>
          </div>

          <template v-else>
            <!-- Desktop table (clickable rows) -->
            <div class="hidden md:block card overflow-x-auto">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Nomor</th>
                    <th>Nama</th>
                    <th>Lomba</th>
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
                    <td class="font-mono text-xs text-[#4B5563] tracking-tight" :title="p.nomor">
                      {{ shortNomor(p.nomor) }}
                    </td>
                    <td class="font-bold text-[#111827]">{{ p.nama }}</td>
                    <td class="text-xs">
                      <span v-if="lombaById(p.lombaId)" class="inline-flex items-center gap-1.5">
                        <span aria-hidden="true">{{ lombaById(p.lombaId)!.emoji }}</span>
                        <span class="text-[#374151] truncate max-w-[160px] inline-block align-middle">
                          {{ lombaById(p.lombaId)!.nama }}
                        </span>
                      </span>
                      <span v-else class="text-[#6B7280]">—</span>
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
                    <td class="text-xs text-[#4B5563] whitespace-nowrap">
                      {{ timeAgo(new Date(p.createdAt * 1000).toISOString()) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile card list -->
            <div class="md:hidden space-y-2">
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
                <div class="recent-card-foot !text-[#6B7280]">
                  <span>
                    <i class="far fa-clock text-[10px]" aria-hidden="true" />
                    {{ timeAgo(new Date(p.createdAt * 1000).toISOString()) }}
                  </span>
                  <i class="fas fa-chevron-right recent-card-arrow !text-[#9CA3AF]" aria-hidden="true" />
                </div>
              </NuxtLink>
            </div>
          </template>
        </div>

        <!-- Per Lomba -->
        <div>
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-extrabold text-[#111827]">Per Lomba</h3>
            <NuxtLink
              to="/admin/lomba"
              class="text-xs text-primary font-bold hover:underline inline-flex items-center gap-1"
            >
              <span>Kelola</span>
              <i class="fas fa-arrow-right text-[10px]" aria-hidden="true" />
            </NuxtLink>
          </div>
          <div v-if="lombaWithCount.length === 0" class="card p-6 text-center text-[#4B5563] text-xs">
            <i class="fas fa-trophy text-3xl text-[#CBD5E1] mb-2 block" aria-hidden="true" />
            Belum ada lomba.
            <NuxtLink to="/admin/lomba" class="text-primary underline font-bold block mt-1.5">
              Buat lomba pertama
            </NuxtLink>
          </div>
          <div v-else class="space-y-2">
            <NuxtLink
              v-for="l in lombaWithCount"
              :key="l.id"
              :to="`/admin/peserta/${l.id}`"
              class="lomba-mini-card"
            >
              <div class="lomba-mini-emoji" aria-hidden="true">{{ l.emoji }}</div>
              <div class="flex-1 min-w-0">
                <div class="text-xs font-bold text-[#111827] truncate leading-tight">{{ l.nama }}</div>
                <div :class="['lomba-mini-status', `lomba-mini-status-${l.status}`]">
                  <i class="fas fa-circle text-[5px]" aria-hidden="true" />
                  <span>{{ l.status }}</span>
                </div>
              </div>
              <div class="text-right flex-shrink-0">
                <div class="text-base font-extrabold text-[#111827] leading-none tabular-nums">{{ l.count }}</div>
                <div class="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wide mt-0.5">peserta</div>
              </div>
            </NuxtLink>
          </div>
        </div>
      </div>
    </template>
  </AdminShell>
</template>
