import type { Listing } from './store';

// 首頁 masonry 固定欄位：CSS columns 會全域重新平衡，追加一頁就成版卡跳欄（2026-12-31 Tony 真機回報）。
// 改做 JS 分流：每欄一條獨立 list，貪心派卡去最矮嗰欄；派法係 sequential，追加只會加喺每欄尾部，舊卡唔郁。
// 高矮估算：相 aspect（tall 4/3、square 1、wide 3/4）＋卡身固定高 0.45（相對值，唔使知實際闊）。
export type Ratio = 'tall' | 'wide' | 'square';

const RATIO_ORDER: Ratio[] = ['tall', 'wide', 'square'];
const RATIO_H: Record<Ratio, number> = { tall: 4 / 3, wide: 3 / 4, square: 1 };
const BODY_H = 0.45;

export function ratioForIndex(i: number): Ratio {
  return RATIO_ORDER[i % 3];
}

export function splitMasonry(listings: Listing[], nCols: number): { listing: Listing; index: number }[][] {
  const cols: { listing: Listing; index: number }[][] = Array.from({ length: Math.max(1, nCols) }, () => []);
  const heights = new Array(Math.max(1, nCols)).fill(0);
  listings.forEach((listing, i) => {
    const h = RATIO_H[ratioForIndex(i)] + BODY_H;
    let target = 0;
    for (let c = 1; c < heights.length; c++) {
      if (heights[c] < heights[target]) target = c;
    }
    cols[target].push({ listing, index: i });
    heights[target] += h;
  });
  return cols;
}
