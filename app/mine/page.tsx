'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Listing } from '@/lib/store';
import { timeAgo, rentPeriodLabel, overdueDays } from '@/lib/store';
import { call, type ThreadView } from '@/lib/api';
import { loadMyListings, mergeListings, updateMyListing, removeMyListing } from '@/lib/myListings';
import { loadFavourites } from '@/lib/favourites';
import { unreadCount } from '@/lib/chatState';
import { motion, MotionConfig } from 'motion/react';
import { MOTION_EASE, CARD_ENTER_RISE_PX, CARD_ENTER_S, cardEnterDelay } from '@/lib/motion';
import ThemeToggle from '@/components/ThemeToggle';
import MineChart from '@/components/MineChart';
import ListingCard from '@/components/ListingCard';

export default function Mine() {
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [liked, setLiked] = useState<Listing[]>([]);
  const [renting, setRenting] = useState<{ listing: Listing; dueDate: string; threadId: string }[]>([]);
  const [rentedOut, setRentedOut] = useState<Record<string, string>>({});
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('notice')) setNotice(decodeURIComponent(q.get('notice') as string));
  }, []);

  const refresh = async () => {
    const r = await call('myListings');
    const server = r.ok ? (r.listings as Listing[]) : [];
    setMyListings(mergeListings(server, loadMyListings()));
    const rt = await call('listThreads');
    if (rt.ok) {
      const threads = rt.threads as ThreadView[];
      setUnread(unreadCount(threads));
      // 租借狀態：我租出咗嘅（我嘅貨借出咗）同我租緊嘅（我係租客）
      const out: Record<string, string> = {};
      const ing: { listing: Listing; dueDate: string; threadId: string }[] = [];
      threads.forEach((t) => {
        if (!t.rental || t.rental.status !== '借出咗' || !t.listing) return;
        if (t.listing.mine) out[t.listingId] = t.rental.dueDate;
        else if (t.buyer === '我') ing.push({ listing: t.listing, dueDate: t.rental.dueDate, threadId: t.id });
      });
      setRentedOut(out);
      setRenting(ing);
    }
    // 我讚好咗：由全部貨（有貨＋自己 local 嘅貨）搵返收藏咗嗰啲
    const favIds = loadFavourites();
    if (favIds.length > 0) {
      const rl = await call('listListings', { q: '', category: '', subject: '', grade: '', district: '' });
      const all = rl.ok ? (rl.listings as Listing[]) : [];
      const merged = mergeListings(all, loadMyListings());
      setLiked(merged.filter((l) => favIds.includes(l.id)));
    } else {
      setLiked([]);
    }
  };

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, []);

  const markSold = async (id: string) => {
    const r = await call('markSold', { id });
    if (r.ok) {
      updateMyListing(id, { status: '已售出' });
      setNotice('已經標做已售出');
      refresh();
    } else {
      setError(r.error || '標唔到已售出');
    }
  };

  const relist = async (id: string) => {
    const r = await call('relist', { id });
    if (r.ok) {
      updateMyListing(id, { status: '有貨' });
      setNotice('已經重新上架');
      refresh();
    } else {
      setError(r.error || '上架唔到');
    }
  };

  const deleteListing = async (id: string) => {
    const r = await call('deleteListing', { id });
    if (r.ok) {
      removeMyListing(id);
      setConfirmDelete(null);
      setNotice('已經刪除呢件貨');
      refresh();
    } else {
      // Server 冇呢件貨（例如 cold start 之後）：淨係刪 local 嗰件
      removeMyListing(id);
      setConfirmDelete(null);
      setNotice('已經刪除呢件貨');
      refresh();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <h1>我的貨</h1>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {unread > 0 && (
        <Link className="summary-card" href="/chats">
          <span className="unread-badge" aria-hidden="true">
            {unread}
          </span>
          <span>
            有 <b>{unread} 個傾偈</b>有未讀回覆，撳入去睇下。
          </span>
        </Link>
      )}
      <section className="section" aria-label="外觀">
        <div className="section-head">
          <h2>外觀</h2>
        </div>
        <div className="mine-row theme-row">
          <span>深色模式</span>
          <ThemeToggle label="深色模式開關" />
        </div>
      </section>
      {myListings.length > 0 && (
        <section className="section" aria-label="我放嘅貨統計">
          <div className="section-head">
            <h2>我嘅貨・按類別</h2>
          </div>
          <div className="mine-row chart-row">
            <MineChart listings={myListings} />
          </div>
        </section>
      )}
      {loading ? (
        <div aria-hidden="true">
          <div className="skel skel-line" />
          <div className="skel skel-line short" />
        </div>
      ) : myListings.length === 0 ? (
        <div className="empty">
          <h3>你未放過貨</h3>
          <p>去「放貨」放第一件啦。</p>
        </div>
      ) : (
        myListings.map((l, i) => {
          const isRental = (l.kind || '出售') === '租借';
          const dueDate = rentedOut[l.id];
          const overdue = dueDate ? overdueDays(dueDate) : 0;
          return (
            <motion.div
              key={l.id}
              className="mine-row"
              initial={{ opacity: 0, y: CARD_ENTER_RISE_PX }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) }}
            >
              <h3>{l.title}</h3>
              <p className="small">
                {l.category} · {l.subject} · {l.grade} · {l.condition} · {l.district} · {timeAgo(l.createdAt)}上架 · {l.views} 次瀏覽
              </p>
              <p>
                <span className="price">
                  {isRental && l.rentPrice && l.rentPeriod ? `HK$${l.rentPrice}／${rentPeriodLabel(l.rentPeriod)}` : `HK$${l.price}`}
                </span>{' '}
                {l.status === '已售出' ? (
                  <span className="badge sold">已售出</span>
                ) : l.status === '借出咗' ? (
                  <span className="badge sold">借出咗</span>
                ) : isRental ? (
                  <span className="badge rent">租借</span>
                ) : (
                  <span className="badge">有貨</span>
                )}
              </p>
              {dueDate && (
                <p className="small">
                  借出咗 · 還書日期 {dueDate}
                  {overdue > 0 ? ` · 逾期 ${overdue} 日` : ''}
                </p>
              )}
              <div className="mine-actions">
                <Link className="btn btn-ghost" href={`/listing/${l.id}`}>
                  睇詳情
                </Link>
                <Link className="btn btn-ghost" href={`/sell?edit=${l.id}`}>
                  編輯
                </Link>
                {l.status === '有貨' ? (
                  <button className="btn btn-primary" onClick={() => markSold(l.id)}>
                    標已售出
                  </button>
                ) : l.status === '借出咗' ? null : (
                  <button className="btn btn-primary" onClick={() => relist(l.id)}>
                    重新上架
                  </button>
                )}
                {confirmDelete === l.id ? (
                  <button className="btn btn-danger" onClick={() => deleteListing(l.id)}>
                    撳多次確認刪除
                  </button>
                ) : (
                  <button className="btn btn-danger" onClick={() => setConfirmDelete(l.id)}>
                    刪除
                  </button>
                )}
              </div>
            </motion.div>
          );
        })
      )}
      {renting.length > 0 && (
        <section className="section" aria-label="我租緊">
          <div className="section-head">
            <h2>我租緊</h2>
          </div>
          {renting.map(({ listing, dueDate }, i) => {
            const overdue = overdueDays(dueDate);
            return (
              <motion.div
                key={listing.id}
                className="mine-row"
                initial={{ opacity: 0, y: CARD_ENTER_RISE_PX }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) }}
              >
                <h3>{listing.title}</h3>
                <p className="small">
                  HK${listing.rentPrice}／{listing.rentPeriod ? rentPeriodLabel(listing.rentPeriod) : ''} · 還書日期 {dueDate}
                  {overdue > 0 ? ` · 逾期 ${overdue} 日` : ''}
                </p>
                <div className="mine-actions">
                  <Link className="btn btn-ghost" href={`/chat/${listing.id}`}>
                    去傾偈約還書
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </section>
      )}
      <section className="section" aria-label="我讚好咗">
        <div className="section-head">
          <h2>我讚好咗</h2>
        </div>
        {liked.length === 0 ? (
          <p className="small">未收藏過任何貨。見到鍾意嘅貨，撳心心就會存喺呢度。</p>
        ) : (
          <div className="grid">
            {liked.map((l, i) => (
              <motion.div
                key={l.id}
                className="mine-liked-card"
                initial={{ opacity: 0, y: CARD_ENTER_RISE_PX }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: CARD_ENTER_S, ease: MOTION_EASE, delay: cardEnterDelay(i) }}
              >
                <ListingCard listing={l} />
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </MotionConfig>
  );
}
