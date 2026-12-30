'use client';
import { Fragment, use, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { call, type ThreadView, type Meta } from '@/lib/api';
import { MEETUP_PLACES, rentPeriodLabel, overdueDays, meetupDayLabel, type Meetup } from '@/lib/store';
import { markThreadRead, lastHumanMessageId } from '@/lib/chatState';
import { ArrowLeftIcon } from '@/components/icons';
import { Avatar } from '@/components/ListingCard';
import BreathDot from '@/components/BreathDot';
import { pushToast } from '@/lib/toast';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { MOTION_EASE, MSG_POP_SPRING, MSG_POP_RISE_PX, PROPOSAL_SWAP_S } from '@/lib/motion';

export default function ChatThread({ params }: { params: Promise<{ id: string }> }) {
  const { id: listingId } = use(params);
  const [thread, setThread] = useState<ThreadView | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatText, setChatText] = useState('');
  // 傳送緊：等緊 sendMessage 回覆嗰陣，傳送掣變呼吸光點＋「傳送緊…」，兼防重複撳
  const [sending, setSending] = useState(false);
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
  const sellerConfirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const threadRef = useRef<ThreadView | null>(null);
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

  useEffect(() => {
    threadRef.current = thread;
  }, [thread]);

  useEffect(() => () => {
    if (autoReplyTimer.current) clearTimeout(autoReplyTimer.current);
    if (sellerConfirmTimer.current) clearTimeout(sellerConfirmTimer.current);
    if (typingLeaveTimer.current) clearTimeout(typingLeaveTimer.current);
  }, []);

  // 模擬賣家確認（示範）：買家提議之後，賣家打緊字約 2 秒，然後確認。提議已經唔係提議中嗰陣就唔做嘢。
  const scheduleSellerConfirm = (kind: 'meetup' | 'return') => {
    if (sellerConfirmTimer.current) clearTimeout(sellerConfirmTimer.current);
    setTyping(true);
    sellerConfirmTimer.current = setTimeout(async () => {
      const cur = threadRef.current;
      const pending = kind === 'meetup' ? cur?.meetup : cur?.rental?.returnMeetup;
      if (cur && pending?.status === '提議中' && pending.proposedBy === 'me') {
        const action = kind === 'meetup' ? 'respondMeetup' : 'respondReturn';
        const r = await call(action, { threadId: cur.id, accept: true, by: 'other' });
        if (r.ok) setThread(r.thread);
      }
      // 打字提示先滑走 200ms，同上面 sendChat 嗰套一樣
      setTypingLeaving(true);
      typingLeaveTimer.current = setTimeout(() => {
        setTyping(false);
        setTypingLeaving(false);
      }, 200);
    }, 2000);
  };

  // 面交日子時間一行：12月30日週三 · 15:32
  const meetupWhenLine = (m: Meetup) =>
    `${new Date(`${m.date}T00:00:00`).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short' })} · ${m.time}`;

  // 已經約好嗰張卡：今日／聽日／已過期放最前做倒數，其他日子淨係顯示日期
  const meetupAgreedWhen = (m: Meetup) => {
    const dl = meetupDayLabel(m.date);
    const line = meetupWhenLine(m);
    return dl === '今日' || dl === '聽日' || dl === '已過期' ? `${dl} · ${line}` : line;
  };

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
    if (!thread || !chatText.trim() || sending) return;
    const text = chatText.trim();
    setChatText('');
    setSending(true);
    try {
      const r = await call('sendMessage', { threadId: thread.id, text });
      if (!r.ok) {
        setError(r.error || '傳送唔到');
        return;
      }
      pushToast('訊息已送出');
      setThread(r.thread);
      setTyping(true);
    } finally {
      setSending(false);
    }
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

  const proposeMeetup = async () => {
    if (!thread || busy) return;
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
    setBusy(true);
    const r = await call('proposeMeetup', { threadId: thread.id, date: mDate, time: mTime, place });
    setBusy(false);
    if (r.ok) {
      setThread(r.thread);
      setMeetupOpen(false);
      if (r.thread.meetup?.status === '提議中' && r.thread.meetup.proposedBy === 'me') scheduleSellerConfirm('meetup');
    } else setMeetupError(r.error || '約唔到');
  };

  // 回覆對方嘅面交提議（買家撳確認／拒絕）
  const respondMeetup = async (accept: boolean) => {
    if (!thread || busy) return;
    setBusy(true);
    const r = await call('respondMeetup', { threadId: thread.id, accept, by: 'me' });
    setBusy(false);
    if (r.ok) setThread(r.thread);
    else setError(r.error || '回覆唔到');
  };

  // 回覆對方嘅還書提議（買家撳確認／拒絕）
  const respondReturn = async (accept: boolean) => {
    if (!thread || busy) return;
    setBusy(true);
    const r = await call('respondReturn', { threadId: thread.id, accept, by: 'me' });
    setBusy(false);
    if (r.ok) setThread(r.thread);
    else setError(r.error || '回覆唔到');
  };

  const cancelReturn = async () => {
    if (!thread || busy) return;
    setBusy(true);
    const r = await call('cancelReturn', { threadId: thread.id });
    setBusy(false);
    if (r.ok) setThread(r.thread);
  };

  // 改提議：開返表單，填返原本嘅日期、時間、地點
  const openEditMeetup = (m: Meetup, isReturn: boolean) => {
    setMDate(m.date);
    setMTime(m.time);
    if ((MEETUP_PLACES[thread?.listing?.district || ''] || []).includes(m.place)) {
      setMPlace(m.place);
      setMCustomPlace('');
    } else {
      setMPlace('其他');
      setMCustomPlace(m.place);
    }
    setMeetupError('');
    setReturnError('');
    if (isReturn) setReturnOpen(true);
    else setMeetupOpen(true);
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
      if (r.thread.meetup?.status === '提議中' && r.thread.meetup.proposedBy === 'me') scheduleSellerConfirm('meetup');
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
      if (r.thread.rental?.returnMeetup?.status === '提議中' && r.thread.rental.returnMeetup.proposedBy === 'me') scheduleSellerConfirm('return');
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

  const meetup = thread.meetup;
  const returnMeetup = rental?.returnMeetup || null;

  // 底部卡片換咗邊款（提議 → 已確認／表單開合），crossfade 用嘅 key——淨係 branch 變先換，撳掣／busy 唔會觸發
  const bottomKey = () => {
    if (!isRental) {
      if (!meetup) return meetupOpen ? 'form' : 'toggle';
      if (meetup.status === '已確認') return 'agreed';
      if (meetup.status === '提議中') return meetupOpen && meetup.proposedBy === 'me' ? 'form-edit' : `proposal-${meetup.proposedBy}`;
      return meetupOpen ? 'form-retry' : 'note';
    }
    if (!rental) return 'none';
    if (rental.status === '已歸還') return 'returned';
    if (rental.status === '借出咗') {
      if (!returnMeetup) return returnOpen ? 'return-form' : 'return-toggle';
      if (returnMeetup.status === '已確認') return 'return-agreed';
      if (returnMeetup.status === '提議中') return returnOpen && returnMeetup.proposedBy === 'me' ? 'return-form-edit' : `return-proposal-${returnMeetup.proposedBy}`;
      return returnOpen ? 'return-form-retry' : 'return-note';
    }
    if (!meetup) return meetupOpen ? 'borrow-form' : 'borrow-toggle';
    if (meetup.status === '提議中') return meetupOpen && meetup.proposedBy === 'me' ? 'borrow-form-edit' : `borrow-proposal-${meetup.proposedBy}`;
    return meetupOpen ? 'borrow-form-retry' : 'borrow-note';
  };

  const formProps = {
    meetupTip: meta?.meetupTip || '建議去人多嘅公眾地方交收，面交畀現金',
    district: thread.listing?.district || '',
    mDate,
    setMDate,
    mTime,
    setMTime,
    mPlace,
    setMPlace,
    mCustomPlace,
    setMCustomPlace,
    busy,
  };

  // 底部卡片：面交提議／已確認／租借狀態（if/else，唔用巢狀 ternary）
  const renderBottom = () => {
    if (!isRental) {
      if (!meetup) {
        return meetupOpen ? (
          <MeetupForm {...formProps} error={meetupError} confirmLabel="約見面交" onConfirm={proposeMeetup} onClose={() => setMeetupOpen(false)} />
        ) : (
          <button className="btn btn-ghost btn-block meetup-toggle" onClick={() => setMeetupOpen(true)}>
            約見面交
          </button>
        );
      }
      if (meetup.status === '已確認') {
        return (
          <div className="meetup-agreed">
            <p>已經約好面交</p>
            <p className="when">{meetupAgreedWhen(meetup)}</p>
            <p className="where">{meetup.place}</p>
            <button className="btn btn-danger" onClick={cancelMeetup}>
              取消今次約見
            </button>
          </div>
        );
      }
      if (meetup.status === '提議中' && meetup.proposedBy === 'me') {
        if (meetupOpen) {
          return <MeetupForm {...formProps} error={meetupError} confirmLabel="改提議" onConfirm={proposeMeetup} onClose={() => setMeetupOpen(false)} />;
        }
        return (
          <ProposalCard title={`等${thread.seller}確認`} when={meetupWhenLine(meetup)} place={meetup.place}>
            <button className="btn btn-ghost" onClick={cancelMeetup} disabled={busy}>
              取消提議
            </button>
            <button className="btn btn-primary" onClick={() => openEditMeetup(meetup, false)}>
              改提議
            </button>
          </ProposalCard>
        );
      }
      if (meetup.status === '提議中') {
        return (
          <ProposalCard title={`${thread.seller}提議面交`} when={meetupWhenLine(meetup)} place={meetup.place}>
            <button className="btn btn-primary" onClick={() => respondMeetup(true)} disabled={busy}>
              確認
            </button>
            <button className="btn btn-ghost" onClick={() => respondMeetup(false)} disabled={busy}>
              拒絕
            </button>
          </ProposalCard>
        );
      }
      // 已拒絕／已過期：可以再約過
      if (meetupOpen) {
        return <MeetupForm {...formProps} error={meetupError} confirmLabel="約見面交" onConfirm={proposeMeetup} onClose={() => setMeetupOpen(false)} />;
      }
      return (
        <div className="meetup-note">
          <p>
            {meetup.status === '已拒絕'
              ? meetup.proposedBy === 'me'
                ? `${thread.seller}拒絕咗呢個提議，可以再約過。`
                : '你拒絕咗呢個提議，可以再約過。'
              : '提議已過期，可以再約過。'}
          </p>
          <button className="btn btn-ghost btn-block meetup-toggle" onClick={() => setMeetupOpen(true)}>
            約見面交
          </button>
        </div>
      );
    }
    // 租借
    if (!rental) return null;
    if (rental.status === '已歸還') {
      return (
        <div className="meetup-agreed">
          <p>已經還書</p>
          <p className="small" style={{ margin: 0 }}>
            賣家確認收到，件貨已經重新上架。
          </p>
        </div>
      );
    }
    if (rental.status === '借出咗') {
      return (
        <>
          <div className="meetup-agreed">
            <p>已經借出</p>
            <p className="when">
              還書日期{' '}
              {new Date(`${rental.dueDate}T00:00:00`).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short' })}
            </p>
            {overdue > 0 && <p className="when">逾期 {overdue} 日</p>}
          </div>
          {returnMeetup ? (
            returnMeetup.status === '已確認' ? (
              <div className="meetup-agreed">
                <p>已經約好還書</p>
                <p className="when">{meetupAgreedWhen(returnMeetup)}</p>
                <p className="where">{returnMeetup.place}</p>
                <button className="btn btn-primary btn-block" onClick={confirmReturned} disabled={busy}>
                  確認已收書
                </button>
              </div>
            ) : returnMeetup.status === '提議中' && returnMeetup.proposedBy === 'me' ? (
              returnOpen ? (
                <MeetupForm {...formProps} error={returnError} confirmLabel="改提議" onConfirm={arrangeReturn} onClose={() => setReturnOpen(false)} />
              ) : (
                <ProposalCard title={`等${thread.seller}確認還書`} when={meetupWhenLine(returnMeetup)} place={returnMeetup.place}>
                  <button className="btn btn-ghost" onClick={cancelReturn} disabled={busy}>
                    取消提議
                  </button>
                  <button className="btn btn-primary" onClick={() => openEditMeetup(returnMeetup, true)}>
                    改提議
                  </button>
                </ProposalCard>
              )
            ) : returnMeetup.status === '提議中' ? (
              <ProposalCard title={`${thread.seller}提議還書`} when={meetupWhenLine(returnMeetup)} place={returnMeetup.place}>
                <button className="btn btn-primary" onClick={() => respondReturn(true)} disabled={busy}>
                  確認
                </button>
                <button className="btn btn-ghost" onClick={() => respondReturn(false)} disabled={busy}>
                  拒絕
                </button>
              </ProposalCard>
            ) : returnOpen ? (
              <MeetupForm {...formProps} error={returnError} confirmLabel="約還書面交" onConfirm={arrangeReturn} onClose={() => setReturnOpen(false)} />
            ) : (
              <div className="meetup-note">
                <p>{returnMeetup.status === '已拒絕' ? '對方拒絕咗還書提議，可以再約過。' : '還書提議已過期，可以再約過。'}</p>
                <button className="btn btn-ghost btn-block meetup-toggle" onClick={openReturnForm}>
                  約還書面交
                </button>
              </div>
            )
          ) : returnOpen ? (
            <MeetupForm {...formProps} error={returnError} confirmLabel="約還書面交" onConfirm={arrangeReturn} onClose={() => setReturnOpen(false)} />
          ) : (
            <button className="btn btn-ghost btn-block meetup-toggle" onClick={openReturnForm}>
              約還書面交
            </button>
          )}
        </>
      );
    }
    // 未借出：借書提議／表單
    if (meetup) {
      if (meetup.status === '提議中' && meetup.proposedBy === 'me') {
        if (meetupOpen) {
          return <MeetupForm {...formProps} error={meetupError} confirmLabel="改提議" onConfirm={confirmBorrow} onClose={() => setMeetupOpen(false)} />;
        }
        return (
          <ProposalCard
            title={`等${thread.seller}確認借書`}
            when={meetupWhenLine(meetup)}
            place={meetup.place}
            extra={`HK$${rental.rentPrice}／${rentPeriodLabel(rental.period)} · 按金 HK$${rental.deposit}`}
          >
            <button className="btn btn-ghost" onClick={cancelMeetup} disabled={busy}>
              取消提議
            </button>
            <button className="btn btn-primary" onClick={() => openEditMeetup(meetup, false)}>
              改提議
            </button>
          </ProposalCard>
        );
      }
      if (meetup.status === '提議中') {
        return (
          <ProposalCard
            title={`${thread.seller}提議借書`}
            when={meetupWhenLine(meetup)}
            place={meetup.place}
            extra={`HK$${rental.rentPrice}／${rentPeriodLabel(rental.period)} · 按金 HK$${rental.deposit}`}
          >
            <button className="btn btn-primary" onClick={() => respondMeetup(true)} disabled={busy}>
              確認
            </button>
            <button className="btn btn-ghost" onClick={() => respondMeetup(false)} disabled={busy}>
              拒絕
            </button>
          </ProposalCard>
        );
      }
      if (meetupOpen) {
        return <MeetupForm {...formProps} error={meetupError} confirmLabel="約借書面交" onConfirm={confirmBorrow} onClose={() => setMeetupOpen(false)} />;
      }
      return (
        <div className="meetup-note">
          <p>{meetup.status === '已拒絕' ? `${thread.seller}拒絕咗借書提議，可以再約過。` : '借書提議已過期，可以再約過。'}</p>
          <button className="btn btn-ghost btn-block meetup-toggle" onClick={() => setMeetupOpen(true)}>
            約借書面交
          </button>
        </div>
      );
    }
    return meetupOpen ? (
      <MeetupForm {...formProps} error={meetupError} confirmLabel="約借書面交" onConfirm={confirmBorrow} onClose={() => setMeetupOpen(false)} />
    ) : (
      <button className="btn btn-ghost btn-block meetup-toggle" onClick={() => setMeetupOpen(true)}>
        約借書面交
      </button>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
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
          // 得最後一句先 pop 入（新 send／新覆嗰句）；舊訊息 initial={false}，唔會重播
          const isLast = i === thread.messages.length - 1;
          const bubble = (
            <motion.div
              className={`msg ${m.sender}`}
              initial={isLast ? { opacity: 0, y: MSG_POP_RISE_PX, scale: 0.97 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={MSG_POP_SPRING}
            >
              {m.text}
              {m.sender !== 'system' && (
                <div className="msg-time">
                  {m.sender === 'me' ? '我' : thread.seller} ·{' '}
                  {new Date(m.createdAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </motion.div>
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
      <BottomSwap swapKey={bottomKey()}>{renderBottom()}</BottomSwap>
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
        <button className="btn btn-primary" onClick={sendChat} disabled={sending}>
          {sending ? (
            <>
              <BreathDot />
              傳送緊…
            </>
          ) : (
            '傳送'
          )}
        </button>
      </div>
    </div>
    </MotionConfig>
  );
}

// 底部卡片換款 crossfade：提議 → 已確認／表單開合都順滑過渡，唔好即跳（邏輯唔喺呢度，淨係換嘅動畫）
function BottomSwap({ swapKey, children }: { swapKey: string; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={swapKey}
        className="bottom-swap"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.98 }}
        transition={{ duration: PROPOSAL_SWAP_S, ease: MOTION_EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

// 面交提議卡：等對方確認／對方提議等你確認（出現用 msg-in，同訊息一樣）
function ProposalCard(props: { title: string; when: string; place: string; extra?: string; children?: ReactNode }) {
  return (
    <div className="meetup-proposal">
      <p>{props.title}</p>
      <p className="when">{props.when}</p>
      <p className="where">{props.place}</p>
      {props.extra && <p className="small">{props.extra}</p>}
      <div className="meetup-proposal-actions">{props.children}</div>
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
