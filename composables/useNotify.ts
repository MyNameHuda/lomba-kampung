// useNotify composable — shared toast & confirm dialog state via useState().
// Resolver callback lives in a client module closure (not inside useState)
// so state remains serializable and overwritten confirms never hang forever.
import { useState } from "#imports";

export type ToastVariant = "success" | "error" | "info" | "warning";

export type Toast = {
  id: number;
  message: string;
  variant: ToastVariant;
};

export type ConfirmOptions = {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "danger";
};

type ConfirmResolver = (v: boolean) => void;

let _nextId = 1;
const nextId = () => _nextId++;
let _pendingConfirmResolver: ConfirmResolver | null = null;

export function useNotify() {
  const toasts = useState<Toast[]>("notify:toasts", () => []);
  const confirm = useState<{ opts: ConfirmOptions } | null>(
    "notify:confirm",
    () => null
  );

  const push = (message: string, variant: ToastVariant) => {
    const id = nextId();
    toasts.value = [...toasts.value, { id, message, variant }];
  };

  const removeToast = (id: number) => {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  };

  const confirmDialog = (opts: ConfirmOptions): Promise<boolean> => {
    // If another confirm was already open, resolve it as cancelled first so
    // its caller never awaits forever.
    if (_pendingConfirmResolver) {
      const prev = _pendingConfirmResolver;
      _pendingConfirmResolver = null;
      prev(false);
    }
    return new Promise<boolean>((resolve) => {
      _pendingConfirmResolver = resolve;
      confirm.value = { opts };
    });
  };

  const resolveConfirm = (value: boolean) => {
    const resolver = _pendingConfirmResolver;
    _pendingConfirmResolver = null;
    confirm.value = null;
    if (resolver) resolver(value);
  };

  return {
    success: (m: string) => push(m, "success"),
    error: (m: string) => push(m, "error"),
    info: (m: string) => push(m, "info"),
    warning: (m: string) => push(m, "warning"),
    confirm: confirmDialog,
    // exposed for <NotifyProvider> internal use
    toasts,
    confirmState: confirm,
    removeToast,
    resolveConfirm,
  } as const;
}
