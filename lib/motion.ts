// 動效單一來源：數值跟 app/globals.css 嗰套 --motion-* token 完全一致，唔好另起一套 easing。
export const MOTION_EASE: [number, number, number, number] = [0.32, 0.72, 0.24, 1];
export const MOTION_SHEET_S = 0.32;
export const MOTION_MSG_S = 0.25;
// 篩選 sheet 彈簧：約 320ms 定住，damping 令佢有少少 overshoot 然後收返
export const SHEET_SPRING = { type: 'spring', stiffness: 380, damping: 30 } as const;
