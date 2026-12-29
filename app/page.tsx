'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { Listing } from '@/lib/store';
import { call, type Meta } from '@/lib/api';
import { loadMyListings, mergeListings, filterLocal } from '@/lib/myListings';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import NumberFlow from '@number-flow/react';
import { MOTION_EASE, MOTION_MSG_S, MOTION_SHEET_S, SHEET_SPRING_STRONG, CARD_ENTER_RISE_PX, CARD_ENTER_S, cardEnterDelay } from '@/lib/motion';
import { openCommandPalette } from '@/lib/commandPalette';
import ListingCard from '@/components/ListingCard';

type Sort = 'newest' | 'price-asc' | 'price-desc';

const PAGE_SIZE = 12;

function SkeletonGrid() {
  return (
    <div className="grid" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="skel skel-card" />
      ))}
    </div>
  );
}

function HomeContent() {
  const searchParams = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [district, setDistrict] = useState('');
  const [condition, setCondition] = useState('');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [seller, setSeller] = useState('');
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [error, setError] = useState('');
  const [upcoming, setUpcoming] = useState<{ threadId: string; listingId: string; title: string; date: string; time: string; place: string; dayLabel: string; label: string }[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // 閂 sheet：AnimatePresence 播埋退出動畫先 unmount，唔使自己計 320ms timer
  const closeSheet = () => setSheetOpen(false);

  const filtersActive = category || subject || grade || district || condition || priceMin || priceMax || appliedQ || seller || kind || sort !== 'newest';
  const sheetCount =
    [subject, grade, district, condition, priceMin, priceMax].filter(Boolean).length + (sort !== 'newest' ? 1 : 0) + (kind ? 1 : 0);

  // 篩選單開住嗰陣：鎖住底層捲動，撳 Escape 閂埋
  useEffect(() => {
    if (!sheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [sheetOpen]);

  // ?q=：由電腦版頂部搜尋框入嚟；?seller=：由詳情頁「睇佢其他貨」入嚟
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    if (urlQ) {
      setQ(urlQ);
      setAppliedQ(urlQ);
    }
    const urlSeller = searchParams.get('seller') || '';
    if (urlSeller) setSeller(urlSeller);
  }, [searchParams]);

  // #search：由底部導航「搜尋」入嚟，入頁即 focus 搜尋框
  useEffect(() => {
    const focusSearch = () => {
      if (window.location.hash === '#search') searchRef.current?.focus();
    };
    focusSearch();
    window.addEventListener('hashchange', focusSearch);
    return () => window.removeEventListener('hashchange', focusSearch);
  }, []);

  useEffect(() => {
    call('meta').then((r) => {
      if (r.ok) setMeta(r);
    });
    call('listUpcomingMeetups').then((r) => {
      if (r.ok) setUpcoming(r.meetups);
    });
  }, []);

  // 即打即搵：停低 400ms 先至搜，唔使逐個字打 API；「搜尋」掣照舊即刻搜
  useEffect(() => {
    const t = setTimeout(() => setAppliedQ(q), 400);
    return () => clearTimeout(t);
  }, [q]);

  const loadPage = useCallback(
    async (reset: boolean, cursor: string | null) => {
      if (reset) setLoading(true);
      else setLoadingMore(true);
      const r = await call('listListings', {
        q: appliedQ,
        category,
        subject,
        grade,
        district,
        condition,
        seller,
        kind,
        priceMin: priceMin ? Number(priceMin) : null,
        priceMax: priceMax ? Number(priceMax) : null,
        sort,
        cursor: cursor || undefined,
        limit: PAGE_SIZE,
      });
      if (r.ok) {
        let page = r.listings as Listing[];
        if (reset) {
          // 第一頁先合併自己 localStorage 嘅貨（cold start 之後 server 冇咗嗰啲）
          const mine = filterLocal(loadMyListings(), appliedQ, category, subject, grade, district, {
            condition,
            seller,
            kind,
            priceMin: priceMin ? Number(priceMin) : null,
            priceMax: priceMax ? Number(priceMax) : null,
            sort,
          });
          page = mergeListings(page, mine, sort);
        }
        setListings((prev) => (reset ? page : [...prev, ...page.filter((l) => !prev.some((p) => p.id === l.id))]));
        setTotal(r.total as number);
        setNextCursor((r.nextCursor as string | null) || null);
      } else {
        setError(r.error || '載入唔到');
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [appliedQ, category, subject, grade, district, condition, seller, kind, priceMin, priceMax, sort]
  );

  // 篩選一變就由頭載第一頁
  useEffect(() => {
    loadPage(true, null);
  }, [loadPage]);

  // 無限捲動：碌到 sentinel 就載下一頁
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const ob = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && nextCursor && !loading && !loadingMore) {
          loadPage(false, nextCursor);
        }
      },
      { rootMargin: '400px' }
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [nextCursor, loading, loadingMore, loadPage]);

  const clearFilters = () => {
    setQ('');
    setAppliedQ('');
    setCategory('');
    setSubject('');
    setGrade('');
    setDistrict('');
    setCondition('');
    setSeller('');
    setKind('');
    setPriceMin('');
    setPriceMax('');
    setSort('newest');
  };

  return (
    <MotionConfig reducedMotion="user">
      <h1>二手教科書</h1>

      {upcoming.length > 0 && (
        <div className="reminders" aria-label="面交提醒">
          {upcoming.map((u) => (
            <Link key={`${u.threadId}-${u.date}-${u.time}`} className="reminder-card msg-in" href={`/chat/${u.listingId}`}>
              <b>{u.dayLabel} {u.time} · {u.place}</b>
              <span>{u.label} · {u.title}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="search-row">
        <input
          id="search-input"
          ref={searchRef}
          type="search"
          placeholder="打書名或者科目，例如「數學」"
          value={q}
          aria-label="搜尋書名或者科目"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setAppliedQ(q);
          }}
        />
        <button className="btn btn-primary" onClick={() => setAppliedQ(q)}>
          搜尋
        </button>
        <button type="button" className="btn btn-ghost cmdk-trigger" onClick={openCommandPalette} aria-label="快速搜尋（⌘K）">
          ⌘K
        </button>
      </div>
      <div className="chips" role="group" aria-label="類別">
        <button className={`chip${category === '' ? ' active' : ''}`} onClick={() => setCategory('')}>
          全部
        </button>
        {(meta?.categories || []).map((c) => (
          <button key={c} className={`chip${category === c ? ' active' : ''}`} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="filter-row">
        <button className="btn btn-ghost" onClick={() => setSheetOpen(true)}>
          篩選{sheetCount > 0 ? ` · ${sheetCount}` : ''}
        </button>
        {seller && (
          <button className="clear-filters" onClick={() => setSeller('')}>
            賣家：{seller} ✕
          </button>
        )}
        {filtersActive && (
          <button className="clear-filters" onClick={clearFilters}>
            清走晒啲篩選
          </button>
        )}
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      <section className="section" aria-label="貨品">
        {loading && listings.length === 0 ? (
          <SkeletonGrid />
        ) : listings.length === 0 ? (
          <div className="empty">
            <h3>搵唔到啱嘅貨</h3>
            <p>試下放寬條件：清走篩選、打少啲字，或者睇下其他類別。</p>
            <p>或者你係第一個放呢本書嘅人——去「放貨」放上架啦。</p>
            <button className="btn btn-ghost" onClick={clearFilters}>
              清走晒啲篩選
            </button>
          </div>
        ) : (
          <>
            <div className="grid">
              {listings.map((l, i) => (
                <motion.div
                  key={l.id}
                  layout="position"
                  initial={{ opacity: 0, y: CARD_ENTER_RISE_PX }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    layout: { duration: MOTION_SHEET_S, ease: MOTION_EASE },
                    opacity: { duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) },
                    y: { duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) },
                  }}
                  className="card-motion"
                >
                  <ListingCard listing={l} />
                </motion.div>
              ))}
            </div>
            {loadingMore && <SkeletonGrid />}
            {nextCursor ? (
              <div ref={sentinelRef} aria-hidden="true" />
            ) : (
              <p className="feed-end">已經睇晒全部貨</p>
            )}
          </>
        )}
      </section>

      <AnimatePresence>
        {sheetOpen && (
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_MSG_S, ease: MOTION_EASE }}
            onClick={closeSheet}
          >
            <motion.div
              className="sheet"
              role="dialog"
              aria-modal="true"
              aria-label="篩選"
              onClick={(e) => e.stopPropagation()}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={SHEET_SPRING_STRONG}
            >
            <div className="sheet-handle" aria-hidden="true" />
            <div className="sheet-head">
              <h2>篩選</h2>
              <button className="btn btn-ghost" onClick={closeSheet}>
                關閉
              </button>
            </div>
            <div className="filters">
              <select aria-label="出售定租借" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">出售／租借：全部</option>
                <option value="出售">淨係睇出售</option>
                <option value="租借">淨係睇租借</option>
              </select>
              <select aria-label="科目" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">科目：全部</option>
                {(meta?.subjects || []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select aria-label="年級" value={grade} onChange={(e) => setGrade(e.target.value)}>
                <option value="">年級：全部</option>
                {(meta?.grades || []).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select aria-label="地區" value={district} onChange={(e) => setDistrict(e.target.value)}>
                <option value="">地區：全部</option>
                {(meta?.districts || []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select aria-label="新舊程度" value={condition} onChange={(e) => setCondition(e.target.value)}>
                <option value="">新舊：全部</option>
                {(meta?.conditions || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="newest">排序：最新上架</option>
                <option value="price-asc">排序：價錢由低至高</option>
                <option value="price-desc">排序：價錢由高至低</option>
              </select>
            </div>
            <div className="filters">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                aria-label="最低價錢"
                placeholder="最低價錢（HK$）"
                value={priceMin}
                onChange={(e) => setPriceMin(e.target.value)}
              />
              <input
                type="number"
                min="0"
                inputMode="numeric"
                aria-label="最高價錢"
                placeholder="最高價錢（HK$）"
                value={priceMax}
                onChange={(e) => setPriceMax(e.target.value)}
              />
            </div>
            <div className="sheet-foot">
              <button
                className="btn btn-ghost"
                onClick={() => {
                  clearFilters();
                  closeSheet();
                }}
              >
                清除
              </button>
              <button className="btn btn-primary" onClick={closeSheet}>
                顯示 <NumberFlow value={total} format={{ useGrouping: false }} /> 件貨
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<SkeletonGrid />}>
      <HomeContent />
    </Suspense>
  );
}
