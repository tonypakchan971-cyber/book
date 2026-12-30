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
// 相簿轉相：撳箭咀嗰陣新相由側邊滑入（overlay 蓋住 track，轉完即刻對齊 scroll）
export const GALLERY_SLIDE_PX = 60;
export const GALLERY_SLIDE_S = 0.28;
// 放貨轉步：去下一步新步由右滑入（+64 → 0），返上一步調轉方向（舊版 40px，Tony 話唔夠動感）
export const STEP_SLIDE_PX = 64;
export const STEP_SLIDE_S = 0.28;
// 放貨每步入面啲格：入場逐格浮入（fade + 上升 12px，隔 35ms），似主頁卡片 cascade
export const STEP_FIELD_RISE_PX = 12;
export const STEP_FIELD_STAGGER_S = 0.035;
export const STEP_FIELD_S = 0.25;
// 放貨進度條填充：跟住步數郁嘅彈簧，唔好即跳
export const PROGRESS_BAR_SPRING = { type: 'spring', stiffness: 260, damping: 28 } as const;
// 放貨「下一步」／「上一步」掣：撳落去縮一縮再彈返
export const BTN_TAP_SCALE = 0.97;
export const BTN_TAP_SPRING = { type: 'spring', stiffness: 500, damping: 25 } as const;
// 相簿掃完 settle：新相輕微淡入一下，唔好閃
export const GALLERY_SETTLE_S = 0.25;
// 大圖 lightbox：背景淡入 + 相由 0.92 放大彈入
export const LIGHTBOX_SPRING = { type: 'spring', stiffness: 300, damping: 26 } as const;
// 傾偈訊息 pop 入：最後一句先彈，快而輕（scale 0.97 + 上移 8px）
export const MSG_POP_SPRING = { type: 'spring', stiffness: 500, damping: 30 } as const;
export const MSG_POP_RISE_PX = 8;
// 面交提議卡 ↔ 已經約好：crossfade 換卡，唔好即跳
export const PROPOSAL_SWAP_S = 0.22;
// 收藏心心：撳嗰陣由細彈大，有少少 overshoot 再定住
export const FAV_POP_SPRING = { type: 'spring', stiffness: 550, damping: 22 } as const;
// 放上架成功剔（anime.js）：畫圈 + 畫剔，每筆時長
export const PUBLISH_CHECK_DRAW_S = 0.5;
// 放上架成功剔：兩筆之間嘅間隔
export const PUBLISH_CHECK_STAGGER_S = 0.15;
// 掃卡片：pointer 郁超過 10px 先算 drag（跟 gallery swipe fix 同一條線），短撳仍然係 tap
export const SWIPE_DRAG_PX = 10;
// 掃卡片：拖夠呢個距離放手先做動作，唔夠就彈返
export const SWIPE_ACTION_PX = 90;
// 掃卡片：唔夠位彈返原位嘅彈簧
export const SWIPE_SPRING = { type: 'spring', stiffness: 400, damping: 30 } as const;
// 掃卡片：夠位嗰陣先衝一衝再彈返，確認做咗動作
export const SWIPE_CONFIRM_PX = 80;
// 相片放大過場（FLIP clone）：由卡片位飛去大圖位嘅時長
export const FLIP_S = 0.35;
// 收藏爆開：粒子數量（8 粒向外飛）
export const FAV_BURST_COUNT = 8;
// 收藏爆開：粒子飛出距離（px）同埋成個爆開時長
export const FAV_BURST_PX = 26;
export const FAV_BURST_S = 0.5;
// 提示（toast）：每個留幾耐先自動消失；最多疊幾個
export const TOAST_LIFE_MS = 4000;
export const TOAST_MAX = 3;
// 拉到頂更新（pull-to-refresh）：拉夠呢個距離放手先更新
export const PULL_ACTION_PX = 90;
// 呼吸式載入：一粒光點一個呼吸循環幾耐（Mirror circle pulse：慢而靜）
export const BREATHE_S = 1.6;
// 書卡光縫：滑過亮起／滑走熄返嘅過渡（Luminous Card 嗰個 800ms）
export const CARD_SEAM_S = 0.8;
