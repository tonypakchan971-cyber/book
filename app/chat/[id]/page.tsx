'use client';
import { Fragment, use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { call, type ThreadView, type Meta } from '@/lib/api';
import { MEETUP_PLACES, rentPeriodLabel, overdueDays } from '@/lib/store';
import { markThreadRead, lastHumanMessageId } from '@/lib/chatState';
import { ArrowLeftIcon } from '@/components/icons';
import { Avatar } from '@/components/ListingCard';

export default function ChatThread({ params }: { params: Promise<{ id: string }> }) {
  const { id: listingId } = use(params);
  const [thread, setThread] = useState<ThreadView | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatText, setChatText] = useState('');
  const [error, setError] = useState('');
  const [typing, setTyping] = useState(false);
  const [typingLeaving, setTypingLeaving] = useState(false);
  const typingLeaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mDate, setMDate] = useState('');
  const [mTime, setMTime] = useState('');
  const [mPlace, setMPlace] = useState('');
  const [mCustomPlace, setMCustomPlace] = useState('');
  const [meetupError, setMeetupError] = useState('');
  const [meetupOpen, setMeetupOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnError, setReturnError] = useState('');
  const [busy, setBusy] = useState(false);
  const autoReplyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const msgsRef = useRef<HTMLDivElement | null>(null);

  const isRental = !!thread?.rental;
  const rental = thread?.rental || null;
  const overdue = rental && rental.status === '借出咗' && rental.dueDate ? overdueDays(rental.dueDate) : 0;

  useEffect(() => {
    const el = msgsRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [thread?.messages.length, typing]);

  const dayLabel = (ts: number) => {
    const d = new Date(ts);
    if (d.toDateString() === new Date().toDateString()) return '今日';
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  };

  useEffect(() => () => {
    if (autoReplyTimer.current) clearTimeout(autoReplyTimer.current);
    if (typingLeaveTimer.current) clearTimeout(typingLeaveTimer.current);
  }, []);

  useEffect(() => {
    call('meta').then((r) => {
      if (r.ok) setMeta(r);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await call('getThread', { listingId });
      if (cancelled) return;
      if (r.ok) setThread(r.thread);
      else setError(r.error || '開唔到傾偈');
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  const sendChat = async () => {
    if (!thread || !chatText.trim()) return;
    const text = chatText.trim();
    setChatText('');
    const r = await call('sendMessage', { threadId: thread.id, text });
    if (!r.ok) {
      setError(r.error || '傳送唔到');
      return;
    }
    setThread(r.thread);
    setTyping(true);
    if (autoReplyTimer.current) clearTimeout(autoReplyTimer.current);
    autoReplyTimer.current = setTimeout(async () => {
      await call('autoReply', { threadId: thread.id });
      const r2 = await call('getThread', { listingId });
      if (r2.ok) setThread(r2.thread);
      // 打字提示先滑走 200ms，賣家回覆同時淡入，兩段接住嚟
      setTypingLeaving(true);
      typingLeaveTimer.current = setTimeout(() => {
        setTyping(false);
        setTypingLeaving(false);
      }, 200);
    }, 900);
  };

  // 入咗對話頁：最後一句真人訊息記做睇過，未讀 badge 就會消失
  useEffect(() => {
    if (!thread) return;
    markThreadRead(thread.id, lastHumanMessageId(thread));
  }, [thread]);

  const confirmMeetup = async () => {
    if (!thread) return;
    const place = mPlace === '其他' ? mCustomPlace.trim() : mPlace;
    if (!mDate) {
      setMeetupError('請揀日期');
      return;
    }
    if (!mTime) {
      setMeetupError('請揀時間');
      return;
    }
    if (!place) {
      setMeetupError('請揀面交地點');
      return;
    }
    setMeetupError('');
    const r = await call('confirmMeetup', { threadId: thread.id, date: mDate, time: mTime, place });
    if (r.ok) setThread(r.thread);
    else setMeetupError(r.error || '約唔到');
  };

  const cancelMeetup = async () => {
    if (!thread) return;
    const r = await call('cancelMeetup', { threadId: thread.id });
    if (r.ok) setThread(r.thread);
  };

  const openReturnForm = () => {
    setMDate('');
    setMTime('');
    setMPlace('');
    setMCustomPlace('');
    setReturnError('');
    setReturnOpen(true);
  };

  const confirmBorrow = async () => {
    if (!thread || busy) return;
    const place = mPlace === '其他' ? mCustomPlace.trim() : mPlace;
    if (!mDate) { setMeetupError('請揀日期'); return; }
    if (!mTime) { setMeetupError('請揀時間'); return; }
    if (!place) { setMeetupError('請揀面交地點'); return; }
    setMeetupError('');
    setBusy(true);
    const r = await call('confirmBorrow', { threadId: thread.id, date: mDate, time: mTime, place });
    setBusy(false);
    if (r.ok) {
      setThread(r.thread);
      setMeetupOpen(false);
    } else {
      setMeetupError(r.error || '約唔到');
    }
  };

  const cancelRental = async () => {
    if (!thread || busy) return;
    setBusy(true);
    const r = await call('cancelRental', { threadId: thread.id });
    setBusy(false);
    if (r.ok) setThread(r.thread);
  };

  const arrangeReturn = async () => {
    if (!thread || busy) return;
    const place = mPlace === '其他' ? mCustomPlace.trim() : mPlace;
    if (!mDate) { setReturnError('請揀日期'); return; }
    if (!mTime) { setReturnError('請揀時間'); return; }
    if (!place) { setReturnError('請揀面交地點'); return; }
    setReturnError('');
    setBusy(true);
    const r = await call('arrangeReturn', { threadId: thread.id, date: mDate, time: mTime, place });
    setBusy(false);
    if (r.ok) {
      setThread(r.thread);
      setReturnOpen(false);
    } else {
      setReturnError(r.error || '約唔到');
    }
  };

  const confirmReturned = async () => {
    if (!thread || busy) return;
    setBusy(true);
    const r = await call('confirmReturned', { threadId: thread.id });
    setBusy(false);
    if (r.ok) setThread(r.thread);
    else setError(r.error || '確認唔到');
  };

  if (loading) {
    return (
      <>
        <div className="skel skel-line" />
        <div className="skel skel-line short" />
        <div className="skel skel-line" />
      </>
    );
  }

  if (!thread) {
    return (
      <div className="empty">
        <h3>開唔到呢個傾偈</h3>
        <p>{error || '呢件貨可能已經賣出或者下架。'}</p>
        <Link className="btn btn-primary" href="/chats">
          返去傾偈列表
        </Link>
      </div>
    );
  }

  return (
    <div className="chat-page">
      <div className="chat-topbar">
        <Link className="chat-back" href="/chats" aria-label="返去傾偈列表">
          <ArrowLeftIcon size={20} />
        </Link>
        <Avatar name={thread.seller} />
        <div className="chat-who">
          <b>{thread.seller}</b>
          <span>
            {thread.listing
              ? isRental && thread.rental
                ? `${thread.listing.title} · 租 HK$${thread.rental.rentPrice}／${rentPeriodLabel(thread.rental.period)} · `
                : `${thread.listing.title} · HK$${thread.listing.price} · `
              : ''}
            訊息唔會顯示電話號碼
          </span>
        </div>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="msgs" ref={msgsRef}>
        {thread.messages.map((m, i) => {
          const prev = thread.messages[i - 1];
          const showDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
          const bubble = (
            <div className={`msg ${m.sender}`}>
              {m.text}
              {m.sender !== 'system' && (
                <div className="msg-time">
                  {m.sender === 'me' ? '我' : thread.seller} ·{' '}
                  {new Date(m.createdAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </div>
          );
          return (
            <Fragment key={m.id}>
              {showDay && <div className="date-sep">{dayLabel(m.createdAt)}</div>}
              {m.sender === 'system' ? (
                bubble
              ) : (
                <div className={`msg-row ${m.sender}`}>
                  {m.sender === 'other' && <Avatar name={thread.seller} />}
                  {bubble}
                </div>
              )}
            </Fragment>
          );
        })}
        {(typing || typingLeaving) && (
          <div className="msg-row other">
            <Avatar name={thread.seller} />
            <div className={`msg other typing-bubble${typingLeaving ? ' leaving' : ''}`}>
              <span className="typing-dots">
                <i />
                <i />
                <i />
              </span>{' '}
              {thread.seller}打緊字…
            </div>
          </div>
        )}
      </div>
      {thread.meetup && !isRental ? (
        <div className="meetup-agreed">
          <p>已經約好面交</p>
          <p className="when">
            {new Date(`${thread.meetup.date}T00:00:00`).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short' })} · {thread.meetup.time}
          </p>
          <p className="where">{thread.meetup.place}</p>
          <button className="btn btn-danger" onClick={cancelMeetup}>
            取消今次約見
          </button>
        </div>
      ) : isRental && rental ? (
        rental.status === '已歸還' ? (
          <div className="meetup-agreed">
            <p>已經還書</p>
            <p className="small" style={{ margin: 0 }}>
              賣家確認收到，件貨已經重新上架。
            </p>
          </div>
        ) : rental.status === '借出咗' ? (
          <>
            <div className="meetup-agreed">
              <p>已經借出</p>
              <p className="when">
                還書日期{' '}
                {new Date(`${rental.dueDate}T00:00:00`).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short' })}
              </p>
              {overdue > 0 && <p className="when">逾期 {overdue} 日</p>}
            </div>
            {rental.returnMeetup ? (
              <div className="meetup-agreed">
                <p>已經約好還書</p>
                <p className="when">
                  {new Date(`${rental.returnMeetup.date}T00:00:00`).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short' })} · {rental.returnMeetup.time}
                </p>
                <p className="where">{rental.returnMeetup.place}</p>
                <button className="btn btn-primary btn-block" onClick={confirmReturned} disabled={busy}>
                  確認已收書
                </button>
              </div>
            ) : returnOpen ? (
              <MeetupForm
                meetupTip={meta?.meetupTip || '建議去人多嘅公眾地方交收，面交畀現金'}
                district={thread.listing?.district || ''}
                mDate={mDate}
                setMDate={setMDate}
                mTime={mTime}
                setMTime={setMTime}
                mPlace={mPlace}
                setMPlace={setMPlace}
                mCustomPlace={mCustomPlace}
                setMCustomPlace={setMCustomPlace}
                error={returnError}
                busy={busy}
                confirmLabel="約還書"
                onConfirm={arrangeReturn}
                onClose={() => setReturnOpen(false)}
              />
            ) : (
              <button className="btn btn-ghost btn-block meetup-toggle" onClick={openReturnForm}>
                約還書
              </button>
            )}
          </>
        ) : meetupOpen ? (
          <MeetupForm
            meetupTip={meta?.meetupTip || '建議去人多嘅公眾地方交收，面交畀現金'}
            district={thread.listing?.district || ''}
            mDate={mDate}
            setMDate={setMDate}
            mTime={mTime}
            setMTime={setMTime}
            mPlace={mPlace}
            setMPlace={setMPlace}
            mCustomPlace={mCustomPlace}
            setMCustomPlace={setMCustomPlace}
            error={meetupError}
            busy={busy}
            confirmLabel="約借書面交"
            onConfirm={confirmBorrow}
            onClose={() => setMeetupOpen(false)}
          />
        ) : (
          <button className="btn btn-ghost btn-block meetup-toggle" onClick={() => setMeetupOpen(true)}>
            約借書面交
          </button>
        )
      ) : meetupOpen ? (
        <MeetupForm
          meetupTip={meta?.meetupTip || '建議去人多嘅公眾地方交收，面交畀現金'}
          district={thread.listing?.district || ''}
          mDate={mDate}
          setMDate={setMDate}
          mTime={mTime}
          setMTime={setMTime}
          mPlace={mPlace}
          setMPlace={setMPlace}
          mCustomPlace={mCustomPlace}
          setMCustomPlace={setMCustomPlace}
          error={meetupError}
          busy={busy}
          confirmLabel="約見面交"
          onConfirm={confirmMeetup}
          onClose={() => setMeetupOpen(false)}
        />
      ) : (
        <button className="btn btn-ghost btn-block meetup-toggle" onClick={() => setMeetupOpen(true)}>
          約見面交
        </button>
      )}
      <div className="chat-input">
        <input
          type="text"
          placeholder="打訊息…"
          aria-label="打訊息"
          value={chatText}
          onChange={(e) => setChatText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') sendChat();
          }}
        />
        <button className="btn btn-primary" onClick={sendChat}>
          傳送
        </button>
      </div>
    </div>
  );
}

// 借書／還書／買書共用嘅面交日期時間地點 picker（原本買書用嗰個，抽出嚟畀三邊共用）
function MeetupForm(props: {
  meetupTip: string;
  district: string;
  mDate: string;
  setMDate: (v: string) => void;
  mTime: string;
  setMTime: (v: string) => void;
  mPlace: string;
  setMPlace: (v: string) => void;
  mCustomPlace: string;
  setMCustomPlace: (v: string) => void;
  error: string;
  busy: boolean;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const {
    meetupTip, district, mDate, setMDate, mTime, setMTime, mPlace, setMPlace,
    mCustomPlace, setMCustomPlace, error, busy, confirmLabel, onConfirm, onClose,
  } = props;
  return (
    <div className="meetup-form">
      <p className="small" style={{ margin: 0 }}>
        {meetupTip}
      </p>
      <div>
        <label htmlFor="m-date">約邊日</label>
        <input
          id="m-date"
          type="date"
          min={new Date().toISOString().slice(0, 10)}
          value={mDate}
          onChange={(e) => setMDate(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="m-time">約幾點</label>
        <input id="m-time" type="time" value={mTime} onChange={(e) => setMTime(e.target.value)} />
      </div>
      <div>
        <label htmlFor="m-place">約邊度面交</label>
        <select id="m-place" value={mPlace} onChange={(e) => setMPlace(e.target.value)}>
          <option value="">揀一個人多嘅公眾地方</option>
          {(MEETUP_PLACES[district] || []).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
          <option value="其他">其他（自己填）</option>
        </select>
        {mPlace === '其他' && (
          <input
            type="text"
            placeholder="填一個人多嘅公眾地方，唔好填住址"
            aria-label="其他面交地點"
            value={mCustomPlace}
            onChange={(e) => setMCustomPlace(e.target.value)}
            style={{ marginTop: 'var(--space-2)' }}
          />
        )}
      </div>
      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}
      <button className="btn btn-primary btn-block" onClick={onConfirm} disabled={busy}>
        {confirmLabel}
      </button>
      <button className="btn btn-ghost btn-block" onClick={onClose}>
        收起
      </button>
    </div>
  );
}
