import './globals.css';
import type { Metadata } from 'next';
import Shell from '@/components/Shell';

export const metadata: Metadata = { title: '二手教科書', description: '全港中學生二手教科書、補充練習、歷屆試題同文具買賣 — App 內傾偈，面交畀現金' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-HK">
      <head>
        {/* 深色模式：喺 paint 之前就定好 data-theme，唔好閃一下淺色先轉深色；邏輯同 lib/theme.ts 一致 */}
        <link rel="preconnect" href="https://images.unsplash.com" />
        <link rel="preconnect" href="https://images.pexels.com" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
