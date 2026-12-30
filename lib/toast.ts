// 提示（toast）：細 event bus，跟 lib/favourites.ts 嗰套 CustomEvent 做法，唔用 context。
// 另外 keep 一份 pending：mount 嗰陣 push 嘅 toast（例如放完貨 ?fresh=1）可能快過 ToastStack 掛 listener，
// 淨靠 event 會走失，所以 ToastStack mount 嗰陣會攞埋 pending。
type PendingToast = { id: number; message: string };
let nextId = 1;
let pending: PendingToast[] = [];

export function pushToast(message: string) {
  if (typeof window === 'undefined') return;
  const toast = { id: nextId++, message };
  pending.push(toast);
  window.setTimeout(() => {
    pending = pending.filter((t) => t.id !== toast.id);
  }, 5000);
  window.dispatchEvent(new CustomEvent('toast-push', { detail: toast }));
}

export function takePendingToasts(): PendingToast[] {
  const out = pending;
  pending = [];
  return out;
}
