// 快速搜尋開關：Shell 嘅 topnav ⌘K 掣同主頁搜尋列 ⌘K 掣靠呢個 event 叫醒 CommandPalette
export const OPEN_COMMAND_PALETTE_EVENT = 'open-command-palette';

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
}
