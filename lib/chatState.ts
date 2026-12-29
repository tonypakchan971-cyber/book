// 傾偈未讀狀態：存喺呢部機嘅 localStorage，記住每個對話最後睇過邊句訊息。
// 最後一句係賣家講、而你未睇過，就係未讀。入咗對話頁就當睇過。
import type { ThreadView } from './api';

const KEY = 'chat-last-seen';

type LastSeen = Record<string, string>;

function load(): LastSeen {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as LastSeen) : {};
  } catch {
    return {};
  }
}

export function isThreadUnread(t: ThreadView): boolean {
  // System 訊息（例如約見／取消通知）唔計：未讀睇最後一句真人訊息
  const msgs = (t.messages || []).filter((m) => m.sender !== 'system');
  if (msgs.length === 0) return false;
  const last = msgs[msgs.length - 1];
  if (last.sender !== 'other') return false;
  return load()[t.id] !== last.id;
}

/** 最後一句真人訊息（唔計 system 訊息） */
export function lastHumanMessageId(t: ThreadView): string {
  const msgs = (t.messages || []).filter((m) => m.sender !== 'system');
  return msgs.length ? msgs[msgs.length - 1].id : '';
}

export function unreadCount(threads: ThreadView[]): number {
  return threads.filter(isThreadUnread).length;
}

/** 入咗對話頁：將最後一句記做睇過 */
export function markThreadRead(threadId: string, lastMessageId: string) {
  if (!lastMessageId) return;
  try {
    const seen = load();
    seen[threadId] = lastMessageId;
    window.localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    // 存唔到都唔好搞爛成個 app
  }
}
