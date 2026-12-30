'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { Listing } from '@/lib/store';
import { call } from '@/lib/api';
import { CATEGORIES, SUBJECTS, GRADES, DISTRICTS, CONDITIONS } from '@/lib/store';
import { loadMyListings, mergeListings, filterLocal } from '@/lib/myListings';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import NumberFlow from '@number-flow/react';
import { MOTION_EASE, MOTION_MSG_S, SHEET_SPRING_STRONG, CARD_ENTER_RISE_PX, CARD_ENTER_S, cardEnterDelay, FLIP_S, PULL_ACTION_PX } from '@/lib/motion';
import { splitMasonry, ratioForIndex } from '@/lib/masonry';
import { captureSharedPhoto, takeSharedPhoto, reducedMotion, type SharedPhotoRect } from '@/lib/sharedPhoto';
import { pushToast } from '@/lib/toast';
import ListingCard from '@/components/ListingCard';
import SwipeCard from '@/components/SwipeCard';

type Sort = 'newest' | 'price-asc' | 'price-desc';

const PAGE_SIZE = 12;

function SkeletonGrid() {
  return (
    <div className="grid" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="skel-card-wrap">
          <div className={`skel skel-photo${i % 3 === 0 ? ' ar-tall' : i % 3 === 2 ? ' ar-square' : ''}`} />
          <div className="skel skel-line" />
          <div className="skel skel-line short" />
        </div>
      ))}
    </div>
  );
}

function HomeContent() {
  const searchParams = useSearchParams();
  const [meta, setMeta] = useState<{ categories: string[]; subjects: string[]; grades: string[]; districts: string[]; conditions: string[] } | null>(null);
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
  // 固定欄 masonry：720px 斷點跟返 CSS（2 欄手機／3 欄桌面）；轉斷點嗰陣先重新分流
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 720px)');
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  const columns = useMemo(() => splitMasonry(listings, wide ? 3 : 2), [listings, wide]);
  // 拉到頂更新：手指喺最頂向下拉，先 track，唔截捲動
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef({ startY: 0, active: false });
  // 返轉頭 FLIP：詳情頁記低嘅大圖 rect，等目標卡出現先播縮返去
  const flipBackPendingRef = useRef<SharedPhotoRect | null>(null);
  const [flipBack, setFlipBack] = useState<{ from: SharedPhotoRect; to: SharedPhotoRect; src: string } | null>(null);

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

  // meta 係常數，直接由 lib/store import，唔使打多一次 /api/app
  useEffect(() => {
    setMeta({ categories: CATEGORIES, subjects: SUBJECTS, grades: GRADES, districts: DISTRICTS, conditions: CONDITIONS });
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

  // 首頁 masthead 件數：由 0 滾上去（NumberFlow 逐位滾動）
  const [shownTotal, setShownTotal] = useState(0);
  useEffect(() => {
    if (total > 0) setShownTotal(total);
  }, [total]);

  // 主動更新（拉到頂 PTR＋「更新」掣共用）：淨係重新載入第一頁，碌緊嗰陣唔會自己觸發
  const doRefresh = useCallback(async () => {
    if (loading || refreshing) return;
    setRefreshing(true);
    await loadPage(true, null);
    setRefreshing(false);
    pushToast('已經更新到最新');
  }, [loading, refreshing, loadPage]);

  const onTouchStart = (e: React.TouchEvent) => {
    if (sheetOpen || window.scrollY > 0) return;
    pullRef.current = { startY: e.touches[0].clientY, active: true };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!pullRef.current.active) return;
    const dy = e.touches[0].clientY - pullRef.current.startY;
    if (dy > 0) setPull(Math.min(dy * 0.5, 120));
    else {
      pullRef.current.active = false;
      setPull(0);
    }
  };
  const onTouchEnd = () => {
    if (!pullRef.current.active) return;
    pullRef.current.active = false;
    if (pull >= PULL_ACTION_PX) void doRefresh();
    setPull(0);
  };

  // 撳卡片入詳情：記低張相嘅位，等詳情頁畫 clone 飛過去（淨係有真相嘅卡；Cover 色塊唔做）
  const captureCardPhoto = (e: React.MouseEvent, l: Listing) => {
    if (reducedMotion()) return;
    if (!(e.target as HTMLElement).closest('a.card')) return;
    const img = (e.currentTarget as HTMLElement).querySelector('.card-photo img') as HTMLElement | null;
    if (!img) return;
    const r = img.getBoundingClientRect();
    if (r.width < 10) return;
    captureSharedPhoto({ id: l.id, src: (l.photos || [])[0], x: r.left, y: r.top, w: r.width, h: r.height });
  };

  // 返轉頭 FLIP：目標卡未出現（例如喺第 2 頁）就等下一次載入；載晒都搵唔到就放棄
  useEffect(() => {
    if (flipBackPendingRef.current == null) flipBackPendingRef.current = takeSharedPhoto();
    const saved = flipBackPendingRef.current;
    if (!saved || reducedMotion() || listings.length === 0) return;
    const t = window.setTimeout(() => {
      const img = document.querySelector(`[data-listing-id="${saved.id}"] .card-photo img`) as HTMLElement | null;
      if (!img) {
        if (!nextCursor) flipBackPendingRef.current = null;
        return;
      }
      const r = img.getBoundingClientRect();
      if (r.width < 10) return;
      flipBackPendingRef.current = null;
      setFlipBack({ from: saved, to: { id: saved.id, src: saved.src, x: r.left, y: r.top, w: r.width, h: r.height }, src: saved.src });
    }, 80);
    return () => window.clearTimeout(t);
  }, [listings, nextCursor]);

  useEffect(() => {
    return () => {
      flipBackPendingRef.current = null;
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="ptr-wrap" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {(pull > 0 || refreshing) && (
        <div
          className="ptr-indicator"
          role="status"
          style={{ transform: `translate(-50%, ${pull > 0 ? pull - 56 : 0}px)` }}
        >
          {refreshing ? '更新緊…' : pull >= PULL_ACTION_PX ? '放開就更新' : '向下拉更新'}
        </div>
      )}
      {flipBack && (
        <motion.img
          src={flipBack.src}
          alt=""
          aria-hidden="true"
          style={{ position: 'fixed', zIndex: 100, objectFit: 'cover', borderRadius: 12, pointerEvents: 'none', left: 0, top: 0, margin: 0 }}
          initial={{ x: flipBack.from.x, y: flipBack.from.y, width: flipBack.from.w, height: flipBack.from.h, opacity: 1 }}
          animate={{ x: flipBack.to.x, y: flipBack.to.y, width: flipBack.to.w, height: flipBack.to.h, opacity: 1 }}
          transition={{ duration: FLIP_S, ease: MOTION_EASE }}
          onAnimationComplete={() => setFlipBack(null)}
        />
      )}
      <div className="masthead">
        <h1 className="home-title">二手教科書</h1>
        {total > 0 && (
          <p className="masthead-count">
            全港中學生嘅二手書市集 · 而家有 <NumberFlow value={shownTotal} format={{ useGrouping: false }} /> 件貨
          </p>
        )}
      </div>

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
        <button className="btn btn-ghost" onClick={() => void doRefresh()} disabled={refreshing || loading}>
          {refreshing ? '更新緊…' : '⟳ 更新'}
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
            <div className="feed-masonry">
              {columns.map((col, ci) => (
                <div key={ci} className="masonry-col">
                  {col.map(({ listing: l, index: i }) => (
                    <motion.div
                      key={l.id}
                      initial={{ opacity: 0, y: CARD_ENTER_RISE_PX }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        opacity: { duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) },
                        y: { duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) },
                      }}
                      className="card-motion"
                      onClick={(e) => captureCardPhoto(e, l)}
                    >
                      <SwipeCard listing={l}>
                        <ListingCard listing={l} ratio={ratioForIndex(i)} />
                      </SwipeCard>
                    </motion.div>
                  ))}
                </div>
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
      </div>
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
