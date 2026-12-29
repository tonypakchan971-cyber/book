// 舉報記錄：只存喺呢部機嘅 localStorage，未有後端之前唔會傳去任何地方，
// 亦未有真人審核。UI 嗰度要講明呢一點，唔可以扮成已經交咗俾管理員。
export interface Report {
  listingId: string;
  reason: string;
  createdAt: number;
}

export const REPORT_REASONS = ['價錢／資料唔啱', '疑似詐騙', '貨品有問題', '內容唔恰當', '其他'];

const KEY = 'my-reports';

export function loadReports(): Report[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Report[]) : [];
  } catch {
    return [];
  }
}

export function hasReported(listingId: string): boolean {
  return loadReports().some((r) => r.listingId === listingId);
}

export function saveReport(listingId: string, reason: string) {
  const all = loadReports().filter((r) => r.listingId !== listingId);
  all.push({ listingId, reason, createdAt: Date.now() });
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 存唔到都唔好搞爛成個 app
  }
}
