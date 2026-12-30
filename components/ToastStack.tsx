'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { TOAST_LIFE_MS, TOAST_MAX } from '@/lib/motion';
import { takePendingToasts } from '@/lib/toast';

type Toast = { id: number; message: string };

// 提示疊起（bencho.dev Toast stack）：疊埋一邊只露邊緣，撳開先扇形展開睇晒，唔遮內容。
// 只接真事件：上架成功、訊息已送出、分享成功。唔好為唔存在嘅事件起假 toast。
export default function ToastStack() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [expanded, setExpanded] = useState(false);
  const pathname = usePathname();

  // 換頁即刻清晒 toast：提示只屬於觸發嗰頁，唔可以跟住人去下一頁遮住嘢
  useEffect(() => {
    setToasts([]);
  }, [pathname]);

  useEffect(() => {
    // Mount 嗰陣攞埋未送出嘅 pending（mount 時 push 嘅 toast 快過 listener 掛上）
    const queued = takePendingToasts();
    if (queued.length > 0) {
      setToasts((prev) => [...prev, ...queued].slice(-TOAST_MAX));
      for (const q of queued) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== q.id));
        }, TOAST_LIFE_MS);
      }
    }
    const onPush = (e: Event) => {
      const detail = (e as CustomEvent<{ id: number; message: string }>).detail;
      if (!detail?.message) return;
      setToasts((prev) => [...prev, { id: detail.id, message: detail.message }].slice(-TOAST_MAX));
      setExpanded(false);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== detail.id));
      }, TOAST_LIFE_MS);
    };
    window.addEventListener('toast-push', onPush);
    return () => window.removeEventListener('toast-push', onPush);
  }, []);

  useEffect(() => {
    if (toasts.length === 0) setExpanded(false);
  }, [toasts.length]);

  if (toasts.length === 0) return null;
  const collapsed = !expanded && toasts.length > 1;
  return (
    <div
      className="toast-stack"
      role="status"
      aria-label="提示"
      onClick={() => {
        if (toasts.length > 1) setExpanded((v) => !v);
      }}
    >
      <AnimatePresence>
        {toasts.map((t, i) => {
          const fromTop = toasts.length - 1 - i;
          const peek = collapsed ? fromTop * 10 : 0;
          const scale = collapsed ? 1 - fromTop * 0.04 : 1;
          const opacity = collapsed ? 1 - fromTop * 0.25 : 1;
          return (
            <motion.div
              key={t.id}
              className="toast"
              layout
              initial={{ opacity: 0, y: 16, scale: 0.95 }}
              animate={{ opacity, y: -peek, scale }}
              exit={{ opacity: 0, y: 16, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              style={{ zIndex: toasts.length - fromTop }}
            >
              <span className="toast-msg">{t.message}</span>
              {collapsed && fromTop === 0 && <span className="toast-more">＋{toasts.length - 1} 個提示，撳開睇晒</span>}
              <button
                type="button"
                className="toast-close"
                aria-label="閂埋呢個提示"
                onClick={(e) => {
                  e.stopPropagation();
                  setToasts((prev) => prev.filter((x) => x.id !== t.id));
                }}
              >
                ✕
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
