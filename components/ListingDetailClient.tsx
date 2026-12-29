'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Listing } from '@/lib/store';
import { timeAgo, rentPeriodLabel } from '@/lib/store';
import { call } from '@/lib/api';
import { motion, MotionConfig, AnimatePresence, useAnimationControls } from 'motion/react';
import { MOTION_EASE, DETAIL_ENTER_RISE_PX, DETAIL_ENTER_S, GALLERY_SLIDE_PX, GALLERY_SLIDE_S, GALLERY_SETTLE_S, LIGHTBOX_SPRING } from '@/lib/motion';
import NumberFlow from '@number-flow/react';
import { loadMyListings, updateMyListing } from '@/lib/myListings';
import PublishCheck from './PublishCheck';
import { hasReported, saveReport, REPORT_REASONS } from '@/lib/reports';
import Cover from '@/components/Cover';
import ListingCard, { Avatar, FavButton } from '@/components/ListingCard';
import { EyeIcon, ClockIcon, ArrowLeftIcon, ShareIcon, FlagIcon } from '@/components/icons';

const VIEWED_KEY = 'viewed-listings';

function viewedThisSession(id: string): boolean {
  try {
    const raw = sessionStorage.getItem(VIEWED_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    return list.includes(id);
  } catch {
    return false;
  }
}

function markViewedThisSession(id: string) {
  try {
    const raw = sessionStorage.getItem(VIEWED_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(id)) sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...list, id]));
  } catch {
    // 存唔到都唔好搞爛成個頁面
  }
}

export default function ListingDetailClient({ id }: { id: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [notice, setNotice] = useState('');
  const [isFresh, setIsFresh] = useState(false);
  const [error, setError] = useState('');
  const [others, setOthers] = useState<Listing[]>([]);
  const [similar, setSimilar] = useState<Listing[]>([]);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reported, setReported] = useState(false);
  const [gIndex, setGIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  // 撳箭咀轉相：新相由側邊滑入嘅 overlay（蓋住 track，播完即刻對齊 scroll，唔會穿崩）
  const [slideOverlay, setSlideOverlay] = useState<{ index: number; dir: 1 | -1 } | null>(null);
  const slideBackup = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 掃完停低：新相輕微淡入一下
  const galleryControls = useAnimationControls();
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPulsedRef = useRef(0);
  const galleryRef = useRef<HTMLDivElement | null>(null);
  // 拖過先唔當撳：手指郁超過 10px 就唔開放大相，等短拖唔會誤觸
  const dragRef = useRef({ x: 0, y: 0, moved: false });
  const onGalleryPointerDown = (e: React.PointerEvent) => {
    dragRef.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onGalleryPointerMove = (e: React.PointerEvent) => {
    if (Math.abs(e.clientX - dragRef.current.x) > 10 || Math.abs(e.clientY - dragRef.current.y) > 10) dragRef.current.moved = true;
  };

  // 相簿：碌嗰陣計返而家睇緊第幾張（snap 置中之後先計）；停低 140ms 冇再碌 = settle，新相淡入一下
  const onGalleryScroll = () => {
    const el = galleryRef.current;
    if (!el) return;
    const w = el.clientWidth || 1;
    const idx = Math.min(Math.max(0, Math.round(el.scrollLeft / w)), Math.max(0, (detail?.photos?.length || 1) - 1));
    setGIndex(idx);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      if (idx !== lastPulsedRef.current) {
        lastPulsedRef.current = idx;
        galleryControls.start({ opacity: [0.8, 1], transition: { duration: GALLERY_SETTLE_S, ease: MOTION_EASE } });
      }
    }, 140);
  };
  // 轉相播完：track 即刻跳去目標（overlay 蓋住，睇唔到跳），然後收起 overlay
  const finishSlide = (index: number) => {
    if (slideBackup.current) {
      clearTimeout(slideBackup.current);
      slideBackup.current = null;
    }
    const el = galleryRef.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior: 'auto' });
    setSlideOverlay(null);
  };
  const goPhoto = (dir: 1 | -1) => {
    const el = galleryRef.current;
    const photos = detail?.photos || [];
    if (!el || photos.length < 2) return;
    const next = (gIndex + dir + photos.length) % photos.length;
    setSlideOverlay({ index: next, dir });
    // 保險：如果 onAnimationComplete 冇觸發（例如減弱動態），600ms 後都一定要對齊 + 收起
    if (slideBackup.current) clearTimeout(slideBackup.current);
    slideBackup.current = setTimeout(() => finishSlide(next), 600);
  };

  // 全屏睇相嗰陣撳 Escape 閂埋
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('fresh') === '1') {
      setNotice('已經放上架，買家而家搵到你件貨');
      setIsFresh(true);
    }
    setReported(hasReported(id));
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      // 瀏覽次數：同一個 browser session 每件貨淨係計一次
      const already = viewedThisSession(id);
      const r = await call('getListing', { id, count: !already });
      if (cancelled) return;
      if (r.ok) {
        setDetail(r.listing);
        if (!already) markViewedThisSession(id);
      } else {
        // Server 冇呢件貨（例如 cold start 之後自己放嘅貨）：睇下 localStorage 有冇
        const mine = loadMyListings().find((l) => l.id === id);
        if (mine) {
          const bumped = already ? mine : { ...mine, views: (mine.views || 0) + 1 };
          if (!already) {
            updateMyListing(id, { views: bumped.views });
            markViewedThisSession(id);
          }
          setDetail(bumped);
        } else {
          setNotFound(true);
        }
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // 賣家其他貨品＋相似貨品
  useEffect(() => {
    if (!detail) return;
    call('listListings', { q: '', category: '', subject: '', grade: '', district: '' }).then((r) => {
      if (!r.ok) return;
      const all = r.listings as Listing[];
      const mine = loadMyListings();
      const merged = [...mine, ...all.filter((l) => !mine.some((m) => m.id === l.id))];
      setOthers(merged.filter((l) => l.seller === detail.seller && l.id !== detail.id && l.status === '有貨').slice(0, 4));
      setSimilar(merged.filter((l) => l.subject === detail.subject && l.id !== detail.id && l.status === '有貨').slice(0, 4));
    });
  }, [detail]);

  const openChat = async () => {
    const r = await call('getThread', { listingId: id });
    if (r.ok) {
      router.push(`/chat/${id}`);
    } else {
      setError(r.error || '開唔到傾偈');
    }
  };

  const share = async () => {
    const url = window.location.href;
    setIsFresh(false);
    try {
      await navigator.clipboard.writeText(url);
      setNotice('已經複製連結，可以分享俾朋友');
    } catch {
      setNotice(`連結：${url}`);
    }
  };

  const submitReport = () => {
    saveReport(id, reportReason);
    setReported(true);
    setShowReport(false);
    setIsFresh(false);
    setNotice('已經記錄你嘅舉報。留意：呢個版本只係存喺呢部機，未有真人審核，正式版會交俾管理員跟進。');
  };

  if (loading) {
    return (
      <>
        <div className="skel" style={{ height: 260, borderRadius: 'var(--radius-lg)' }} />
        <div className="skel skel-line" />
        <div className="skel skel-line short" />
        <div className="skel skel-line" />
      </>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="empty">
        <h3>搵唔到呢件貨</h3>
        <p>可能已經下架，或者條 link 打錯咗。</p>
        <Link className="btn btn-primary" href="/">
          返去首頁
        </Link>
      </div>
    );
  }

  // 入場：成版一齊淡入 + 輕微上移，一次過，唔逐件排隊
  return (
    <MotionConfig reducedMotion="user">
    <motion.div
      className="detail-enter"
      initial={{ opacity: 0, y: DETAIL_ENTER_RISE_PX }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DETAIL_ENTER_S, ease: MOTION_EASE }}
    >
      <Link className="back" href="/">
        <ArrowLeftIcon size={18} /> 返去瀏覽
      </Link>
      {notice && (
        <div className={`notice${isFresh ? ' notice-publish' : ''}`} role="status">
          {isFresh && <PublishCheck />}
          {notice}
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {detail.photos && detail.photos.length > 0 ? (
        <motion.div className="gallery" aria-label="貨品相片" animate={galleryControls}>
          <div className="gallery-track" ref={galleryRef} onScroll={onGalleryScroll} onPointerDown={onGalleryPointerDown} onPointerMove={onGalleryPointerMove}>
            {detail.photos.map((src, i) => (
              <button key={src} type="button" className="gallery-slide" onClick={() => { if (!dragRef.current.moved) setLightbox(true); }} aria-label={`放大睇第 ${i + 1} 張相`}>
                <img src={src} alt={`${detail.title}（相 ${i + 1}）`} />
              </button>
            ))}
          </div>
          {detail.photos.length > 1 && (
            <>
              <button type="button" className="gallery-nav prev" onClick={() => goPhoto(-1)} aria-label="上一張相">
                ‹
              </button>
              <button type="button" className="gallery-nav next" onClick={() => goPhoto(1)} aria-label="下一張相">
                ›
              </button>
              <span className="gallery-count">
                {gIndex + 1} / {detail.photos.length}
              </span>
            </>
          )}
          <AnimatePresence initial={false}>
            {slideOverlay && (
              <motion.img
                key={slideOverlay.index}
                src={detail.photos[slideOverlay.index]}
                alt=""
                aria-hidden="true"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                initial={{ x: slideOverlay.dir * GALLERY_SLIDE_PX, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: GALLERY_SLIDE_S, ease: MOTION_EASE }}
                onAnimationComplete={() => finishSlide(slideOverlay.index)}
              />
            )}
          </AnimatePresence>
        </motion.div>
      ) : (
        <Cover listing={detail} big />
      )}
      <AnimatePresence>
        {lightbox && detail.photos && detail.photos.length > 0 && (
          <motion.div
            className="lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="放大相片"
            onClick={() => setLightbox(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
          >
            <motion.img
              src={detail.photos[gIndex]}
              alt={`${detail.title}（相 ${gIndex + 1}）`}
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0, transition: { duration: 0.2, ease: MOTION_EASE } }}
              transition={LIGHTBOX_SPRING}
            />
            <span className="lightbox-hint">撳任何地方閂返</span>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="detail-price">
        {(detail.kind || '出售') === '租借' && detail.rentPrice && detail.rentPeriod ? (
          <>
            <NumberFlow value={detail.rentPrice} prefix="HK$" format={{ useGrouping: false }} />／{rentPeriodLabel(detail.rentPeriod)}
          </>
        ) : (
          <NumberFlow value={detail.price} prefix="HK$" format={{ useGrouping: false }} />
        )}
      </div>
      <h1>{detail.title}</h1>
      <p className="sub">
        {detail.category} · {detail.subject} · {detail.grade}
      </p>
      <div className="detail-seller">
        <Avatar name={detail.seller} size="md" />
        <div className="who">
          <b>{detail.seller}</b>
          <span>
            <ClockIcon size={13} /> {timeAgo(detail.createdAt)} 上架 · <EyeIcon size={13} /> <NumberFlow value={detail.views} format={{ useGrouping: false }} /> 次瀏覽
          </span>
          <Link className="seller-others-link" href={`/?seller=${encodeURIComponent(detail.seller)}`}>
            睇{detail.seller}嘅其他貨
          </Link>
        </div>
        {detail.status === '已售出' ? (
          <span className="badge sold">已售出</span>
        ) : detail.status === '借出咗' ? (
          <span className="badge sold">借出咗</span>
        ) : (detail.kind || '出售') === '租借' ? (
          <span className="badge rent">租借</span>
        ) : (
          <span className="badge">有貨</span>
        )}
      </div>
      <div className="info">
        {(detail.kind || '出售') === '租借' && detail.rentPeriod && (
          <>
            <div className="info-row">
              <span className="k">租期</span>
              <span className="v">{rentPeriodLabel(detail.rentPeriod)}</span>
            </div>
            <div className="info-row">
              <span className="k">租金</span>
              <span className="v">HK${detail.rentPrice}／{rentPeriodLabel(detail.rentPeriod)}</span>
            </div>
            <div className="info-row">
              <span className="k">按金</span>
              <span className="v">{detail.deposit ? `HK$${detail.deposit}` : '唔收按金'}</span>
            </div>
            <div className="info-row">
              <span className="k">書價</span>
              <span className="v">HK${detail.price}</span>
            </div>
          </>
        )}
        <div className="info-row">
          <span className="k">新舊程度</span>
          <span className="v">{detail.condition}</span>
        </div>
        <div className="info-row">
          <span className="k">地區</span>
          <span className="v">{detail.district}</span>
        </div>
        <div className="info-row">
          <span className="k">年份</span>
          <span className="v">{detail.year}</span>
        </div>
      </div>
      {(detail.kind || '出售') === '租借' && (
        <p className="hint">書爛咗或者唔見咗，喺按金入面扣；逾期唔還，扣晒成筆按金。租金同按金面交畀現金。</p>
      )}
      {detail.desc && <p className="desc-text">{detail.desc}</p>}
      <div className="action-bar">
        {detail.mine ? (
          <Link className="btn btn-ghost btn-block" href="/mine">
            呢件係你放嘅貨，去「我的」管理
          </Link>
        ) : detail.status === '已售出' ? (
          <button className="btn btn-primary btn-block" disabled>
            已售出
          </button>
        ) : detail.status === '借出咗' ? (
          <button className="btn btn-primary btn-block" disabled>
            借出咗
          </button>
        ) : (
          <button className="btn btn-primary btn-block" onClick={openChat}>
            {(detail.kind || '出售') === '租借' ? '租借' : '傾偈問下'}
          </button>
        )}
      </div>
      <div className="detail-actions">
        <FavButton listing={detail} label />
        <button type="button" className="btn btn-ghost" onClick={share}>
          <ShareIcon size={18} /> 分享
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setShowReport((v) => !v)}
          disabled={reported}
        >
          <FlagIcon size={18} /> {reported ? '已舉報' : '舉報'}
        </button>
      </div>
      {showReport && !reported && (
        <div className="report-box">
          <label htmlFor="report-reason">
            <b>舉報原因</b>
          </label>
          <select id="report-reason" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <p className="small">舉報只會存喺呢部機，未有真人審核；正式版會交俾管理員跟進。</p>
          <button type="button" className="btn btn-primary btn-block" onClick={submitReport}>
            送出舉報
          </button>
        </div>
      )}
      {others.length > 0 && (
        <section className="section" aria-label="賣家其他貨品">
          <div className="section-head">
            <h2>{detail.seller}嘅其他貨品</h2>
          </div>
          <div className="grid">
            {others.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}
      {similar.length > 0 && (
        <section className="section" aria-label="相似貨品">
          <div className="section-head">
            <h2>相似貨品</h2>
          </div>
          <div className="grid">
            {similar.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}
    </motion.div>
    </MotionConfig>
  );
}
