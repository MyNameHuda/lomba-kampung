<script setup lang="ts">
// NotifyProvider — renders accessible toasts (with hover pause & generous close
// target) and a focus-managed confirm dialog. Mounted once at root level.
import { useNotify } from "~/composables/useNotify";

const { toasts, confirmState, removeToast, resolveConfirm } = useNotify();

const VARIANT_STYLE: Record<
  string,
  { bg: string; text: string; icon: string; border: string; bar: string }
> = {
  success: {
    bg: "bg-white",
    text: "text-[#0B4F3A]",
    icon: "fa-circle-check text-[#0B4F3A]",
    border: "border-[#B4DCCB]",
    bar: "bg-[#0B4F3A]",
  },
  error: {
    bg: "bg-white",
    text: "text-[#9A2411]",
    icon: "fa-circle-exclamation text-[#C8321A]",
    border: "border-[#F2C4B8]",
    bar: "bg-[#C8321A]",
  },
  info: {
    bg: "bg-white",
    text: "text-[#0E6B74]",
    icon: "fa-circle-info text-[#0E6B74]",
    border: "border-[#B9E2E8]",
    bar: "bg-[#0E6B74]",
  },
  warning: {
    bg: "bg-white",
    text: "text-[#9A5804]",
    icon: "fa-triangle-exclamation text-[#9A5804]",
    border: "border-[#F4D58D]",
    bar: "bg-[#F4B63D]",
  },
};

const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();
const pausedIds = new Set<number>();
const cancelBtnRef = ref<HTMLButtonElement | null>(null);
const confirmBtnRef = ref<HTMLButtonElement | null>(null);
let prevActiveEl: HTMLElement | null = null;

function scheduleDismiss(id: number, ms = 4200) {
  if (toastTimers.has(id)) clearTimeout(toastTimers.get(id)!);
  const timer = setTimeout(() => {
    toastTimers.delete(id);
    pausedIds.delete(id);
    removeToast(id);
  }, ms);
  toastTimers.set(id, timer);
}

function pauseToast(id: number) {
  pausedIds.add(id);
  const timer = toastTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    toastTimers.delete(id);
  }
}

function resumeToast(id: number) {
  if (!pausedIds.has(id)) return;
  pausedIds.delete(id);
  if (toasts.value.some((t) => t.id === id)) {
    scheduleDismiss(id, 2200);
  }
}

function dismissToast(id: number) {
  const timer = toastTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    toastTimers.delete(id);
  }
  pausedIds.delete(id);
  removeToast(id);
}

watch(toasts, (curr) => {
  const activeIds = new Set(curr.map((t) => t.id));
  for (const [id, timer] of toastTimers.entries()) {
    if (!activeIds.has(id)) {
      clearTimeout(timer);
      toastTimers.delete(id);
      pausedIds.delete(id);
    }
  }
  for (const t of curr) {
    if (!toastTimers.has(t.id) && !pausedIds.has(t.id)) {
      scheduleDismiss(t.id);
    }
  }
});

watch(confirmState, async (curr, prev) => {
  if (!import.meta.client) return;
  if (curr && !prev) {
    prevActiveEl = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    await nextTick();
    // Focus cancel on destructive confirm so accidental Enter doesn't wipe data
    if (curr.opts.variant === "danger") {
      cancelBtnRef.value?.focus();
    } else {
      confirmBtnRef.value?.focus();
    }
  } else if (!curr && prev) {
    document.body.style.overflow = "";
    prevActiveEl?.focus?.();
    prevActiveEl = null;
  }
});

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && confirmState.value) {
    resolveConfirm(false);
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (import.meta.client) document.body.style.overflow = "";
  for (const timer of toastTimers.values()) clearTimeout(timer);
  toastTimers.clear();
});
</script>

<template>
  <Teleport to="body">
    <!-- Toast stack -->
    <div aria-live="polite" class="notify-toast-container">
      <TransitionGroup name="toast">
        <div
          v-for="t in toasts"
          :key="t.id"
          :role="t.variant === 'error' ? 'alert' : 'status'"
          :class="[
            'notify-toast',
            VARIANT_STYLE[t.variant].bg,
            VARIANT_STYLE[t.variant].text,
            VARIANT_STYLE[t.variant].border,
          ]"
          @mouseenter="pauseToast(t.id)"
          @mouseleave="resumeToast(t.id)"
          @focusin="pauseToast(t.id)"
          @focusout="resumeToast(t.id)"
        >
          <span :class="['notify-toast-bar', VARIANT_STYLE[t.variant].bar]" aria-hidden="true" />
          <i :class="['fas', VARIANT_STYLE[t.variant].icon, 'notify-toast-icon']" aria-hidden="true" />
          <div class="notify-toast-message">{{ t.message }}</div>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            class="notify-toast-close"
            @click="dismissToast(t.id)"
          >
            <i class="fas fa-xmark text-xs" aria-hidden="true" />
          </button>
        </div>
      </TransitionGroup>
    </div>

    <!-- Confirm modal -->
    <div
      v-if="confirmState"
      class="notify-confirm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notify-confirm-title"
      aria-describedby="notify-confirm-message"
      @click="resolveConfirm(false)"
    >
      <div class="notify-confirm-modal" @click.stop>
        <div class="notify-confirm-body">
          <div
            :class="[
              'notify-confirm-icon',
              confirmState.opts.variant === 'danger'
                ? 'notify-confirm-icon-danger'
                : 'notify-confirm-icon-warn',
            ]"
            aria-hidden="true"
          >
            <i
              :class="[
                'fas',
                confirmState.opts.variant === 'danger'
                  ? 'fa-triangle-exclamation'
                  : 'fa-circle-question',
                'text-lg',
              ]"
            />
          </div>
          <div class="notify-confirm-content">
            <h3 id="notify-confirm-title" class="notify-confirm-title">
              {{
                confirmState.opts.title ||
                (confirmState.opts.variant === "danger" ? "Konfirmasi Penghapusan" : "Konfirmasi")
              }}
            </h3>
            <p id="notify-confirm-message" class="notify-confirm-message">
              {{ confirmState.opts.message }}
            </p>
          </div>
        </div>
        <div class="notify-confirm-actions">
          <button
            ref="cancelBtnRef"
            type="button"
            class="btn btn-secondary btn-sm"
            @click="resolveConfirm(false)"
          >
            {{ confirmState.opts.cancelText || "Batal" }}
          </button>
          <button
            ref="confirmBtnRef"
            type="button"
            :class="confirmState.opts.variant === 'danger' ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm'"
            @click="resolveConfirm(true)"
          >
            {{
              confirmState.opts.confirmText ||
              (confirmState.opts.variant === "danger" ? "Hapus" : "Lanjutkan")
            }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.notify-toast-container {
  position: fixed;
  top: calc(14px + env(safe-area-inset-top));
  right: 14px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: min(calc(100vw - 28px), 370px);
  pointer-events: none;
}
.notify-toast {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 8px 10px 14px;
  border-radius: 12px;
  border: 1px solid;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.14);
  overflow: hidden;
  pointer-events: auto;
}
.notify-toast-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
}
.notify-toast-icon {
  font-size: 16px;
  flex-shrink: 0;
}
.notify-toast-message {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  flex: 1;
  word-break: break-word;
}
.notify-toast-close {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: transparent;
  border: none;
  color: #4B5563;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background 0.15s, color 0.15s;
}
.notify-toast-close:hover {
  background: rgba(15, 23, 42, 0.06);
  color: #111827;
}

.toast-enter-active {
  transition: all 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.toast-leave-active {
  transition: all 0.18s ease-in;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(24px) scale(0.96);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(20px) scale(0.96);
}

.notify-confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(3px);
  animation: fadeIn 0.15s ease-out;
}
.notify-confirm-modal {
  background: white;
  border-radius: 16px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
  max-width: 420px;
  width: 100%;
  overflow: hidden;
  animation: scaleIn 0.18s ease-out;
}
.notify-confirm-body {
  padding: 20px;
  display: flex;
  align-items: flex-start;
  gap: 14px;
}
.notify-confirm-icon {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.notify-confirm-icon-danger {
  background: #FDF0EC;
  color: #C8321A;
}
.notify-confirm-icon-warn {
  background: #FEF6E4;
  color: #9A5804;
}
.notify-confirm-content {
  flex: 1;
  min-width: 0;
}
.notify-confirm-title {
  font-size: 16px;
  font-weight: 600;
  color: #11221C;
  margin: 0 0 6px;
}
.notify-confirm-message {
  font-size: 13px;
  color: #475B53;
  line-height: 1.55;
  white-space: pre-line;
  margin: 0;
}
.notify-confirm-actions {
  padding: 14px 20px;
  background: #F5F8F6;
  border-top: 1px solid #D6E2DC;
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}
</style>
