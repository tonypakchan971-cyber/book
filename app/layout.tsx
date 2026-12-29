import './globals.css';
import type { Metadata } from 'next';
import Shell from '@/components/Shell';

export const metadata: Metadata = { title: '二手教科書', description: '全港中學生二手教科書、補充練習、歷屆試題同文具買賣 — App 內傾偈，面交畀現金' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-HK">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
