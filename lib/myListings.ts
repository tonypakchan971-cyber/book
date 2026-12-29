import type { Listing } from './store';

// 自己放嘅貨，存喺瀏覽器 localStorage — 同一個裝置 reload 仲喺度，
// 唔係全網同步，唔可以扮成真同步。淨係存自己放嘅貨，唔存電話、唔存地址。
const KEY = 'my-listings';

export function loadMyListings(): Listing[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Listing[]) : [];
  } catch {
    return [];
  }
}

function saveAll(list: Listing[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // localStorage 滿咗或者唔俾用，唔好搞爛成個 app
  }
}

export function saveMyListing(l: Listing) {
  const all = loadMyListings().filter((x) => x.id !== l.id);
  all.unshift(l);
  saveAll(all);
}

export function updateMyListing(id: string, patch: Partial<Listing>) {
  const all = loadMyListings();
  const i = all.findIndex((x) => x.id === id);
  if (i >= 0) {
    all[i] = { ...all[i], ...patch };
    saveAll(all);
  }
}

export function removeMyListing(id: string) {
  saveAll(loadMyListings().filter((x) => x.id !== id));
}

/** 合併 server 貨同自己 localStorage 嘅貨：id 重複以 local 為準，再按指定排序排。 */
export function mergeListings(server: Listing[], mine: Listing[], sort: 'newest' | 'price-asc' | 'price-desc' = 'newest'): Listing[] {
  const mineIds = new Set(mine.map((l) => l.id));
  const rest = server.filter((l) => !mineIds.has(l.id));
  const merged = [...mine, ...rest];
  if (sort === 'price-asc') merged.sort((a, b) => a.price - b.price || b.createdAt - a.createdAt);
  else if (sort === 'price-desc') merged.sort((a, b) => b.price - a.price || b.createdAt - a.createdAt);
  else merged.sort((a, b) => b.createdAt - a.createdAt);
  return merged;
}

/** 同 server searchListings 一樣嘅篩選邏輯，用嚟篩 local 嘅貨（瀏覽／搜尋，唔包已售出）。 */
export function filterLocal(
  list: Listing[],
  q: string,
  category: string,
  subject: string,
  grade: string,
  district: string,
  opts: { condition?: string; seller?: string; kind?: string; priceMin?: number | null; priceMax?: number | null; sort?: 'newest' | 'price-asc' | 'price-desc' } = {},
): Listing[] {
  const kw = q.trim().toLowerCase();
  const sort = opts.sort || 'newest';
  const out = list.filter((l) => {
    if (l.status !== '有貨') return false;
    if (opts.kind && opts.kind !== '全部' && (l.kind || '出售') !== opts.kind) return false;
    if (category && l.category !== category) return false;
    if (subject && l.subject !== subject) return false;
    if (grade && l.grade !== grade) return false;
    if (district && l.district !== district) return false;
    if (opts.condition && l.condition !== opts.condition) return false;
    if (opts.seller && l.seller !== opts.seller) return false;
    if (opts.priceMin != null && l.price < opts.priceMin) return false;
    if (opts.priceMax != null && l.price > opts.priceMax) return false;
    if (kw && !(l.title.toLowerCase().includes(kw) || l.subject.toLowerCase().includes(kw) || l.publisher.toLowerCase().includes(kw) || l.desc.toLowerCase().includes(kw)))
      return false;
    return true;
  });
  if (sort === 'price-asc') out.sort((a, b) => a.price - b.price || b.createdAt - a.createdAt);
  else if (sort === 'price-desc') out.sort((a, b) => b.price - a.price || b.createdAt - a.createdAt);
  else out.sort((a, b) => b.createdAt - a.createdAt);
  return out;
}
