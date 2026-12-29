'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { HomeIcon, SearchIcon, PlusIcon, ChatIcon, UserIcon, BookIcon } from './icons';

import ThemeToggle from './ThemeToggle';
import CommandPalette from './CommandPalette';
import { openCommandPalette } from '@/lib/commandPalette';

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
            <Link href="/mine" className={pathname === '/mine' ? 'active' : ''}>我的貨</Link>
          </nav>
          <form className="topnav-search" role="search" onSubmit={submitNavSearch}>
            <input
              type="search"
              placeholder="搜尋書名或者科目"
              aria-label="搜尋書名或者科目"
              value={navQ}
              onChange={(e) => setNavQ(e.target.value)}
            />
            <button type="button" className="topnav-cmdk" onClick={openCommandPalette} aria-label="快速搜尋（⌘K）">
              ⌘K
            </button>
            <button type="submit">搜尋</button>
          </form>
          <div className="topnav-cta">
            <ThemeToggle />
            <Link className="btn btn-primary" href="/sell">放貨</Link>
          </div>
        </div>
      </header>

      <main id="main" className="wrap view">{children}</main>
      <CommandPalette />

      {!hideBottomNav && (
        <nav className="bottomnav" aria-label="底部選單">
          {NAV.map(({ href, label, Icon, isActive }) => (
            <Link key={label} href={href} className={isActive(pathname) ? 'active' : ''}>
              <Icon size={22} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
