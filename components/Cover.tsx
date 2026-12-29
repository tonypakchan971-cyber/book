import type { Listing } from '@/lib/store';

// 每個科目一個封面設計：底色＋圖案＋裝飾字，睇落似一本書，唔係淨色色塊。
// 全部用暖紙風入面嘅暖色，唔用冷色。
interface CoverDesign {
  bg: string;
  pattern: string;
  motif: string;
}

const DESIGNS: Record<string, CoverDesign> = {
  '中文': { bg: '#A64B32', pattern: 'repeating-linear-gradient(0deg, rgba(255,255,255,.07) 0 2px, transparent 2px 14px)', motif: '文' },
  '英文': { bg: '#96690F', pattern: 'repeating-linear-gradient(-45deg, rgba(255,255,255,.08) 0 4px, transparent 4px 16px)', motif: 'A' },
  '數學': { bg: '#5B6B3A', pattern: 'linear-gradient(rgba(255,255,255,.09) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.09) 1px, transparent 1px)', motif: 'π' },
  '科學': { bg: '#7A4A2B', pattern: 'radial-gradient(rgba(255,255,255,.16) 1.5px, transparent 1.5px)', motif: '科' },
  '歷史': { bg: '#8A3A26', pattern: 'repeating-linear-gradient(0deg, rgba(0,0,0,.14) 0 3px, transparent 3px 20px)', motif: '史' },
  '地理': { bg: '#6B7A3A', pattern: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,.12) 0 22px, transparent 23px), radial-gradient(circle at 70% 70%, rgba(255,255,255,.10) 0 16px, transparent 17px)', motif: '山' },
  '生物': { bg: '#5B6B3A', pattern: 'radial-gradient(rgba(255,255,255,.13) 2px, transparent 2px)', motif: '生' },
  '化學': { bg: '#96690F', pattern: 'repeating-linear-gradient(60deg, rgba(255,255,255,.08) 0 3px, transparent 3px 14px), repeating-linear-gradient(-60deg, rgba(255,255,255,.08) 0 3px, transparent 3px 14px)', motif: '化' },
  '物理': { bg: '#6E4A2F', pattern: 'radial-gradient(circle at 50% 40%, rgba(255,255,255,.14) 0 10px, transparent 11px), radial-gradient(circle at 50% 40%, transparent 0 26px, rgba(255,255,255,.10) 26px 27px, transparent 28px)', motif: '力' },
  '公民與社會發展': { bg: '#A64B32', pattern: 'repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 3px, transparent 3px 18px)', motif: '公' },
  '電腦': { bg: '#2E2A26', pattern: 'linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)', motif: '</>' },
  '其他': { bg: '#7A4A2B', pattern: 'repeating-linear-gradient(45deg, rgba(255,255,255,.07) 0 5px, transparent 5px 15px)', motif: '書' },
};

export function coverDesign(subject: string): CoverDesign {
  return DESIGNS[subject] || DESIGNS['其他'];
}

export default function Cover({ listing, big }: { listing: Listing; big?: boolean }) {
  const d = coverDesign(listing.subject);
  return (
    <div
      className={big ? 'detail-cover' : 'cover'}
      style={{ backgroundColor: d.bg, backgroundImage: d.pattern, backgroundSize: big ? undefined : '16px 16px' }}
    >
      <span className="cover-spine" aria-hidden="true" />
      <span className="cover-pages" aria-hidden="true" />
      <span className="cover-motif" aria-hidden="true">{d.motif}</span>
      <span className="cat">{listing.category}</span>
      <span className="cover-title">{listing.title}</span>
      <span className="cover-sub">{listing.subject} · {listing.grade}</span>
    </div>
  );
}
