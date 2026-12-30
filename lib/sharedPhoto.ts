// 相片放大過場（FLIP）：App Router 換頁會 unmount 成版，Motion layoutId 跨頁唔生效，
// 所以撳嗰陣經 sessionStorage 傳張相嘅位置去下一頁，下一頁畫 clone 飛過去。只傳位置，唔傳相本身。
export type SharedPhotoRect = { id: string; src: string; x: number; y: number; w: number; h: number };

const KEY = 'shared-photo-rect';

export function captureSharedPhoto(r: SharedPhotoRect) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    // 存唔到就唔播過場，直接跳頁
  }
}

// 攞一次即清，唔好留低舊 rect 下次誤播
export function takeSharedPhoto(): SharedPhotoRect | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SharedPhotoRect;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.src !== 'string' || !(parsed.w > 0) || !(parsed.h > 0)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function reducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
