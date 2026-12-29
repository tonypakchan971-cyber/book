'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import { call } from '@/lib/api';
import type { Listing } from '@/lib/store';
import { OPEN_COMMAND_PALETTE_EVENT } from '@/lib/commandPalette';

/**
 * 快速搜尋（cmdk）：⌘K / Ctrl+K 開，手機撳 ⌘K 掣開。
 * 搜真貨：打字 300ms 之後 call 現有 listListings，頭 6 件；下面四個動作跳去真頁面。
 * shouldFilter={false}：結果係 async 返嚟，唔好等 cmdk 自己 filter。
 */
export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Listing[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setResults([]);
    setSearching(false);
  }, []);

  const go = useCallback(
    (href: string) => {
      close();
      router.push(href);
    },
    [close, router],
  );

  // ⌘K 掣（topnav / 主頁搜尋列）+ 鍵盤 ⌘K / Ctrl+K + Esc
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape' && open) {
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  // 開住嗰陣鎖住底層捲動
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open ]);

  const search = useCallback((q: string) => {
    if (timer.current) clearTimeout(timer.current);
    const trimmed = q.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      const r = await call('listListings', { q: trimmed, category: '', subject: '', grade: '', district: '' });
      if (r.ok) setResults((r.listings as Listing[]).slice(0, 6));
      else setResults([]);
      setSearching(false);
    }, 300);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  if (!open) return null;
  return (
    <div className="cmdk-overlay" onClick={close}>
      <Command label="快速搜尋" className="cmdk" shouldFilter={false} onClick={(e) => e.stopPropagation()}>
        <div className="cmdk-input-row">
          <span aria-hidden="true">⌕</span>
          <Command.Input
            value={query}
            onValueChange={(v) => {
              setQuery(v);
              search(v);
            }}
            placeholder="搵書名、科目… 或者去放貨、傾偈"
            autoFocus
          />
          <button type="button" className="cmdk-esc" onClick={close} aria-label="關閉快速搜尋">
            Esc
          </button>
        </div>
        <Command.List>
          {query.trim() !== '' && results.length === 0 && (
            <div className="cmdk-status">{searching ? '搵緊…' : '搵唔到相關嘅貨'}</div>
          )}
          {results.length > 0 && (
            <Command.Group heading="貨品">
              {results.map((l) => (
                <Command.Item key={l.id} value={l.id} onSelect={() => go(`/listing/${l.id}`)}>
                  <span className="cmdk-title">{l.title}</span>
                  <span className="cmdk-meta">
                    HK${l.price} · {l.district}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          <Command.Group heading="去邊">
            <Command.Item value="sell" onSelect={() => go('/sell')}>
              放貨
            </Command.Item>
            <Command.Item value="chats" onSelect={() => go('/chats')}>
              傾偈
            </Command.Item>
            <Command.Item value="mine" onSelect={() => go('/mine')}>
              我的
            </Command.Item>
            <Command.Item value="home" onSelect={() => go('/')}>
              主頁
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
