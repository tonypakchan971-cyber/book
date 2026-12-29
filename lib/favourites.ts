// 收藏（心心）：存喺呢部機嘅 localStorage，同自己放嘅貨一樣，唔係全網同步。
// 換裝置就睇唔到，唔可以扮成帳號級收藏。
const KEY = 'my-favourites';

export function loadFavourites(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function isFavourite(id: string): boolean {
  return loadFavourites().includes(id);
}

export function toggleFavourite(id: string): boolean {
  const all = loadFavourites();
  const i = all.indexOf(id);
  const nowFav = i < 0;
  if (nowFav) all.push(id);
  else all.splice(i, 1);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 存唔到都唔好搞爛成個 app
  }
  window.dispatchEvent(new CustomEvent('favourites-changed'));
  return nowFav;
}
