'use client';

// 呼吸式載入：一粒慢慢呼吸嘅光點（放大＋變光、再縮返＋變暗），唔係轉圈。
// 用喺相片載入（ListingCard、gallery）同聊天傳送掣；動畫本身喺 app/globals.css 嘅 .breathe-dot。
export default function BreathDot() {
  return <span className="breathe-dot" aria-hidden="true" />;
}
