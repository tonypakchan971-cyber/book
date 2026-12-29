'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { call, type ThreadView } from '@/lib/api';
import NumberFlow from '@number-flow/react';
import { isThreadUnread } from '@/lib/chatState';
import { Avatar } from '@/components/ListingCard';
import { timeAgo, meetupDayLabel } from '@/lib/store';

const REVEAL = 88;

export default function Chats() {
  const [threads, setThreads] = useState<ThreadView[]>([]);
  const [loading, setLoading] = useState(true);
  const [chatQ, setChatQ] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number } | null>(null);
  const suppressClick = useRef(false);

  const refresh = () => {
    call('listThreads').then((r) => {
      if (r.ok) setThreads(r.threads);
      setLoading(false);
    });
  };

  useEffect(refresh, []);

  const closeRow = () => {
    setOpenId(null);
    setConfirmDelete(null);
  };

  // 已確認今日／聽日面交：行數加一行細字（借出咗嘅話係還書，唔係借書面交）
  const upcomingLine = (t: ThreadView) => {
    const rm = t.rental?.status === '借出咗' ? t.rental.returnMeetup : null;
    if (rm?.status === '已確認') {
      const dl = meetupDayLabel(rm.date);
      if (dl === '今日' || dl === '聽日') return `${dl} ${rm.time} 還書`;
    }
    const m = t.meetup;
    if (m?.status === '已確認') {
      const dl = meetupDayLabel(m.date);
      if (dl === '今日' || dl === '聽日') return `${dl} ${m.time} ${t.rental ? '借書面交' : '面交'}`;
    }
    return null;
  };

  const deleteThread = async (threadId: string) => {
    const r = await call('deleteThread', { threadId });
    if (r.ok) {
      closeRow();
      refresh();
    } else {
      setError(r.error || '刪除唔到');
    }
  };

  const onRowPointerDown = (e: React.PointerEvent, id: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (openId && openId !== id) closeRow();
    const base = openId === id ? -REVEAL : 0;
    const startX = e.clientX;
    const startY = e.clientY;
    const startT = performance.now();
    let dx = base;
    let active = false;
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    const move = (ev: PointerEvent) => {
      const raw = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!active) {
        if (Math.abs(raw) > 8 && Math.abs(raw) > Math.abs(dy) * 1.5) {
          active = true;
        } else if (Math.abs(dy) > 10) {
          cleanup();
          return;
        } else {
          return;
        }
      }
      dx = Math.max(-REVEAL, Math.min(0, base + raw));
      setDrag({ id, dx });
    };
    const up = () => {
      cleanup();
      if (!active) return;
      const dt = performance.now() - startT;
      const velocity = (dx - base) / Math.max(dt, 1);
      if (dx <= -REVEAL * 0.3 || velocity < -0.5) {
        setOpenId(id);
        setConfirmDelete(null);
      } else {
        closeRow();
      }
      if (Math.abs(dx - base) > 8) {
        suppressClick.current = true;
        window.setTimeout(() => {
          suppressClick.current = false;
        }, 100);
      }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const kw = chatQ.trim().toLowerCase();
  const filtered = threads.filter((t) => {
    if (!kw) return true;
    return (
      (t.listing?.title || '').toLowerCase().includes(kw) ||
      t.seller.toLowerCase().includes(kw) ||
      (t.lastMessage || '').toLowerCase().includes(kw)
    );
  });

  return (
    <>
      <h1 className="chats-title">傾偈</h1>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <div className="thread-list" aria-hidden="true">
          <div className="skel skel-line" />
          <div className="skel skel-line" />
          <div className="skel skel-line short" />
        </div>
      ) : threads.length === 0 ? (
        <p className="empty-plain">暫時未有傾偈，去瀏覽搵件啱嘅貨，撳「傾偈問下」就開到。</p>
      ) : (
        <>
          <div className="chat-search">
            <input
              type="search"
              placeholder="搜尋傾偈：書名、賣家或者訊息"
              aria-label="搜尋傾偈"
              value={chatQ}
              onChange={(e) => setChatQ(e.target.value)}
            />
          </div>
          {filtered.length === 0 ? (
            <p className="empty-plain">搵唔到相關傾偈，試下打少啲字。</p>
          ) : (
            <div
              className="thread-list"
              onPointerDown={(e) => {
                if (!openId) return;
                const el = (e.target as HTMLElement).closest('[data-thread]');
                if (!el || el.getAttribute('data-thread') !== openId) closeRow();
              }}
            >
              {filtered.map((t) => (
                <div
                  key={t.id}
                  className={`thread-item${drag?.id === t.id ? ' dragging' : ''}`}
                  data-thread={t.id}
                  data-open={openId === t.id}
                >
                  <button
                    type="button"
                    className="thread-delete-reveal"
                    onClick={() => (confirmDelete === t.id ? deleteThread(t.id) : setConfirmDelete(t.id))}
                    aria-label={confirmDelete === t.id ? '確認刪除呢個對話' : `刪除同 ${t.seller} 嘅傾偈`}
                  >
                    {confirmDelete === t.id ? '確認刪除' : '刪除'}
                  </button>
                  <div
                    className="thread-swipe"
                    style={drag?.id === t.id ? { transform: `translateX(${drag.dx}px)` } : undefined}
                    onPointerDown={(e) => onRowPointerDown(e, t.id)}
                  >
                    <Link
                      className="thread"
                      href={`/chat/${t.listingId}`}
                      onClickCapture={(e) => {
                        if (suppressClick.current) {
                          e.preventDefault();
                          suppressClick.current = false;
                        }
                      }}
                    >
                      <Avatar name={t.seller} size="md" />
                      <span className="thread-body">
                        <span className="thread-line1">
                          <b>{t.listing ? t.listing.title : '已下架的貨品'}</b>
                          <span className="thread-time">{timeAgo(t.createdAt)}</span>
                        </span>
                        <span className="thread-line2">
                          <span className="thread-preview">
                            {t.seller}：{t.lastMessage || '未有訊息'}
                          </span>
                          {isThreadUnread(t) && (
                            <span className="unread-badge" aria-label="有未讀回覆">
                              <NumberFlow value={1} />
                            </span>
                          )}
                        </span>
                        {upcomingLine(t) && <span className="thread-meetup">{upcomingLine(t)}</span>}
                      </span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
