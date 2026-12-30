'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { HomeIcon, SearchIcon, PlusIcon, ChatIcon, UserIcon, BookIcon } from './icons';

import ThemeToggle from './ThemeToggle';
import ToastStack from './ToastStack';
import { OPEN_COMMAND_PALETTE_EVENT } from '@/lib/commandPalette';

// ⌘K palette（cmdk）唔好一開頁就載：第一次撳 Cmd/Ctrl+K 先至動態載入
const CommandPalette = dynamic(() => import('./CommandPalette'), { ssr: false });

const NAV = [
  { href: '/', label: '主頁', Icon: HomeIcon, isActive: (p: string) => p === '/' },
  { href: '/#search', label: '搜尋', Icon: SearchIcon, isActive: (_p: string) => false },
  { href: '/sell', label: '放貨', Icon: PlusIcon, isActive: (p: string) => p === '/sell' },
  { href: '/chats', label: '傾偈', Icon: ChatIcon, isActive: (p: string) => p === '/chats' || p.startsWith('/chat/') },
  { href: '/mine', label: '我的', Icon: UserIcon, isActive: (p: string) => p === '/mine' },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // 放貨流程（/sell，包埋 ?edit= 編輯模式）唔要底部導航：用家專心填表，掣列貼實畫面底部；其他頁面照舊
  const hideBottomNav = pathname === '/sell';
  const [navQ, setNavQ] = useState('');
  const [paletteLoaded, setPaletteLoaded] = useState(false);
  // 主按鈕跟隨光暈（Halo Button）：document 級 pointermove，直接寫 --mx／--my 去撳緊嗰粒 .btn-primary 嘅 DOM，
  // 唔經 React state，唔會每個 pointermove 都 re-render；listener 係 passive，唔會拖慢撳掣。
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.('.btn-primary') as HTMLElement | null;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--mx', `${e.clientX - r.left}px`);
      btn.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    return () => document.removeEventListener('pointermove', onMove);
  }, []);
  // 第一次撳 ⌘K：先暖埋個 chunk，載好、mount 咗先至發 open event 叫 palette 開門
  // （唔可以用死 150ms：chunk 未載好嗰陣 event 會走失，要 poll 到 .cmdk 出現為止）
  useEffect(() => {
    if (paletteLoaded) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        void import('./CommandPalette');
        setPaletteLoaded(true);
        const t0 = Date.now();
        const timer = window.setInterval(() => {
          if (document.querySelector('.cmdk') || Date.now() - t0 > 3000) {
            window.clearInterval(timer);
            return;
          }
          window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT));
        }, 100);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteLoaded]);
  const submitNavSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = navQ.trim();
    router.push(q ? `/?q=${encodeURIComponent(q)}` : '/');
  };
  return (
    <div className="page">
      <a className="skip-link" href="#main">跳去主要內容</a>

      <header className="topnav">
        <div className="topnav-inner">
          <Link className="logo" href="/">
            <BookIcon size={22} />
            二手<span>教科書</span>
          </Link>
          <nav className="topnav-menu" aria-label="主選單">
            <Link href="/" className={pathname === '/' ? 'active' : ''}>主頁</Link>
            <Link href="/chats" className={pathname === '/chats' || pathname.startsWith('/chat/') ? 'active' : ''}>傾偈</Link>
            <Link href="/mine" prefetch={false} className={pathname === '/mine' ? 'active' : ''}>我的貨</Link>
          </nav>
          <form className="topnav-search" role="search" onSubmit={submitNavSearch}>
            <input
              type="search"
              placeholder="搜尋書名或者科目"
              aria-label="搜尋書名或者科目"
              value={navQ}
              onChange={(e) => setNavQ(e.target.value)}
            />
            <button type="submit">搜尋</button>
          </form>
          <div className="topnav-cta">
            <ThemeToggle />
            <Link className="btn btn-primary" href="/sell">放貨</Link>
          </div>
        </div>
      </header>

      <main id="main" className="wrap view">{children}</main>
      {paletteLoaded && <CommandPalette />}
      <ToastStack />

      {!hideBottomNav && (
        <nav className="bottomnav" aria-label="底部選單">
          {NAV.map(({ href, label, Icon, isActive }) => (
            <Link key={label} href={href} prefetch={href === '/mine' ? false : undefined} className={isActive(pathname) ? 'active' : ''}>
              <Icon size={22} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
