// 動效單一來源：數值跟 app/globals.css 嗰套 --motion-* token 完全一致，唔好另起一套 easing。
export const MOTION_EASE: [number, number, number, number] = [0.32, 0.72, 0.24, 1];
export const MOTION_SHEET_S = 0.32;
export const MOTION_MSG_S = 0.25;
// 篩選 sheet 彈簧：約 320ms 定住，damping 令佢有少少 overshoot 然後收返
export const SHEET_SPRING = { type: 'spring', stiffness: 380, damping: 30 } as const;
// 放大版 sheet 彈簧：stiffness 低 + damping 低，overshoot 明顯大過舊版（~11px → ~25–35px），但定得快，唔拖
export const SHEET_SPRING_STRONG = { type: 'spring', stiffness: 300, damping: 22 } as const;
// 主頁卡片入場：逐張浮上嚟，stagger 50ms；delay 封頂 250ms，成版 600ms 內播完
export const CARD_ENTER_RISE_PX = 20;
export const CARD_STAGGER_S = 0.05;
export const CARD_ENTER_S = 0.35;
export const cardEnterDelay = (i: number) => Math.min(i, 5) * CARD_STAGGER_S;
// 詳情頁入場：成版一齊淡入 + 輕微上移，一次過，唔逐件排隊
export const DETAIL_ENTER_RISE_PX = 16;
export const DETAIL_ENTER_S = 0.35;
