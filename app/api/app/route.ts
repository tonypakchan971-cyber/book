import { NextRequest, NextResponse } from 'next/server';
import { getState, uid, searchListings, threadView, listingView, rentalDueDate, applyMeetupExpiry, meetupDayLabel, meetupWhenText, CATEGORIES, SUBJECTS, GRADES, DISTRICTS, CONDITIONS, MEETUP_TIP, MEETUP_PLACES } from '@/lib/store';
import type { Category, Condition, Listing, ListingKind, RentPeriod, RentUnit, Meetup, State, ChatThread } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function ok(data: Record<string, unknown>) { return NextResponse.json({ ok: true, ...data }); }
function err(msg: string) { return NextResponse.json({ ok: false, error: msg }); }

const SELLER_REPLIES = [
  '好呀，我哋傾下幾時喺邊度見面啦',
  '仲有呀，你想邊日面交？',
  '冇問題，面交嗰陣睇下先都得',
];

const RENT_UNITS: RentUnit[] = ['星期', '月', '學期'];

/** 租借欄位驗證：租金要係大過 0 嘅整數、按金係大過等於 0 嘅整數（可以係 0）、租期至少 1 */
function parseRentalFields(p: Record<string, unknown>):
  | { ok: true; rentPrice: number; rentPeriod: RentPeriod; deposit: number }
  | { ok: false; error: string } {
  const rentPrice = Number(p.rentPrice);
  if (!rentPrice || rentPrice <= 0 || !Number.isInteger(rentPrice)) return { ok: false, error: '請填正確租金' };
  const deposit = Number(p.deposit);
  if (p.deposit === undefined || p.deposit === '' || !Number.isFinite(deposit) || deposit < 0 || !Number.isInteger(deposit))
    return { ok: false, error: '請填正確按金（可以係 0）' };
  const rp = p.rentPeriod as { n?: unknown; unit?: unknown } | undefined;
  const n = Number(rp?.n);
  const unit = String(rp?.unit || '');
  if (!n || !Number.isInteger(n) || n < 1) return { ok: false, error: '請填租期（至少 1）' };
  if (!RENT_UNITS.includes(unit as RentUnit)) return { ok: false, error: '請揀租期單位' };
  return { ok: true, rentPrice, rentPeriod: { n, unit: unit as RentUnit }, deposit };
}

function validMeetup(p: Record<string, unknown>): { ok: true; date: string; time: string; place: string } | { ok: false; error: string } {
  const date = String(p.date || '');
  const time = String(p.time || '');
  const place = String(p.place || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: '請揀日期' };
  if (!/^\d{2}:\d{2}$/.test(time)) return { ok: false, error: '請揀時間' };
  if (!place) return { ok: false, error: '請揀面交地點' };
  return { ok: true, date, time, place };
}

/** 新提議：狀態提議中，等對方確認 */
function newProposal(date: string, time: string, place: string, proposedBy: 'me' | 'other'): Meetup {
  return { date, time, place, status: '提議中', proposedBy, proposedAt: Date.now() };
}

function pushSystem(st: State, threadId: string, text: string) {
  st.messages.push({ id: uid(), threadId, sender: 'system', text, createdAt: Date.now() });
}

/**
 * 提議／改提議（買賣面交同借書面交共用，寫喺 thread.meetup）：
 * - 已有提議中 + 內容一樣 → 撳兩次都只係同一個提議，唔出多個、唔補訊息
 * - 已有提議中 + 內容唔同 → 就地更新 + 補「已改提議」訊息，24 小時由改嗰刻重新計
 * - 冇提議／提議已完結（拒絕／過期）→ 起新提議
 * - 已確認 → 唔可以直接改，要先取消今次約見
 */
function upsertMeetupProposal(
  st: State,
  t: ChatThread,
  m: { date: string; time: string; place: string },
  proposeText: (when: string, place: string) => string,
  changeText: (when: string, place: string) => string
): { ok: true } | { ok: false; error: string } {
  const cur = t.meetup;
  if (cur && cur.status === '已確認') return { ok: false, error: '已經約好咗，要改就先取消今次約見' };
  const when = meetupWhenText(m.date, m.time);
  if (cur && cur.status === '提議中') {
    if (cur.date === m.date && cur.time === m.time && cur.place === m.place) return { ok: true };
    cur.date = m.date;
    cur.time = m.time;
    cur.place = m.place;
    cur.proposedAt = Date.now();
    pushSystem(st, t.id, changeText(when, m.place));
    return { ok: true };
  }
  t.meetup = newProposal(m.date, m.time, m.place, 'me');
  pushSystem(st, t.id, proposeText(when, m.place));
  return { ok: true };
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { action, ...p } = body;
  const st = getState();
  try {
    switch (action) {
      case 'meta': {
        return ok({ categories: CATEGORIES, subjects: SUBJECTS, grades: GRADES, districts: DISTRICTS, conditions: CONDITIONS, meetupTip: MEETUP_TIP });
      }
      case 'listListings': {
        const num = (v: unknown) => {
          const n = Number(v);
          return Number.isFinite(n) && n > 0 ? n : null;
        };
        const sort = String(p.sort || 'newest');
        const list = searchListings(st, {
          q: String(p.q || ''),
          category: String(p.category || ''),
          subject: String(p.subject || ''),
          grade: String(p.grade || ''),
          district: String(p.district || ''),
          condition: String(p.condition || ''),
          seller: String(p.seller || ''),
          kind: String(p.kind || ''),
          priceMin: num(p.priceMin),
          priceMax: num(p.priceMax),
          sort: sort === 'price-asc' || sort === 'price-desc' ? sort : 'newest',
        });
        // 分頁：cursor 係上一頁最後一件貨嘅 id，limit 預設 12
        const limitRaw = Number(p.limit);
        const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 50) : 12;
        const cursor = String(p.cursor || '');
        let start = 0;
        if (cursor) {
          const idx = list.findIndex((l) => l.id === cursor);
          start = idx >= 0 ? idx + 1 : list.length;
        }
        const page = list.slice(start, start + limit);
        const nextCursor = start + limit < list.length ? page[page.length - 1].id : null;
        return ok({ listings: page, total: list.length, nextCursor });
      }
      case 'getListing': {
        const l = st.listings.find((x) => x.id === String(p.id || ''));
        if (!l) return err('搵唔到呢件貨');
        // 瀏覽次數：同一個 browser session 淨係計一次，client 傳 count:false 就唔加
        if (p.count !== false) l.views += 1;
        return ok({ listing: listingView(l) });
      }
      case 'createListing': {
        const title = String(p.title || '').trim();
        const category = String(p.category || '') as Category;
        const subject = String(p.subject || '');
        const grade = String(p.grade || '');
        const condition = String(p.condition || '') as Condition;
        const price = Number(p.price);
        const district = String(p.district || '');
        if (!title) return err('請填書名');
        if (!CATEGORIES.includes(category)) return err('請揀類別');
        if (!SUBJECTS.includes(subject)) return err('請揀科目');
        if (!GRADES.includes(grade)) return err('請揀年級');
        if (!CONDITIONS.includes(condition)) return err('請揀新舊程度');
        if (!price || price <= 0) return err('請填正確價錢');
        if (!DISTRICTS.includes(district)) return err('請揀地區');
        const kind = String(p.kind || '出售') as ListingKind;
        if (kind !== '出售' && kind !== '租借') return err('請揀出售或者租借');
        let rental: { rentPrice: number; rentPeriod: RentPeriod; deposit: number } | null = null;
        if (kind === '租借') {
          const parsed = parseRentalFields(p);
          if (!parsed.ok) return err(parsed.error);
          rental = parsed;
        }
        const l: Listing = {
          id: uid(), title, category, subject, grade,
          publisher: String(p.publisher || '—').trim() || '—',
          year: String(p.year || '').trim() || '—',
          condition, price, kind, district, seller: '我', status: '有貨',
          ...(rental ? { rentPrice: rental.rentPrice, rentPeriod: rental.rentPeriod, deposit: rental.deposit } : {}),
          desc: String(p.desc || '').trim(),
          photos: Array.isArray(p.photos) ? (p.photos as unknown[]).filter((u): u is string => typeof u === 'string' && u.startsWith('http')).slice(0, 10) : [],
          color: String(p.color || '#0f766e'),
          mine: true, createdAt: Date.now(), views: 0,
        };
        st.listings.push(l);
        return ok({ listing: listingView(l) });
      }
      case 'myListings': {
        return ok({ listings: st.listings.filter((l) => l.mine).sort((a, b) => b.createdAt - a.createdAt).map(listingView) });
      }
      case 'updateListing': {
        const l = st.listings.find((x) => x.id === String(p.id || ''));
        if (!l) return err('搵唔到呢件貨');
        if (!l.mine) return err('得賣家先可以改');
        const title = String(p.title || '').trim();
        const category = String(p.category || '') as Category;
        const subject = String(p.subject || '');
        const grade = String(p.grade || '');
        const condition = String(p.condition || '') as Condition;
        const price = Number(p.price);
        const district = String(p.district || '');
        if (!title) return err('請填書名');
        if (!CATEGORIES.includes(category)) return err('請揀類別');
        if (!SUBJECTS.includes(subject)) return err('請揀科目');
        if (!GRADES.includes(grade)) return err('請揀年級');
        if (!CONDITIONS.includes(condition)) return err('請揀新舊程度');
        if (!price || price <= 0) return err('請填正確價錢');
        if (!DISTRICTS.includes(district)) return err('請揀地區');
        const kind = String(p.kind || '出售') as ListingKind;
        if (kind !== '出售' && kind !== '租借') return err('請揀出售或者租借');
        let rental: { rentPrice: number; rentPeriod: RentPeriod; deposit: number } | null = null;
        if (kind === '租借') {
          const parsed = parseRentalFields(p);
          if (!parsed.ok) return err(parsed.error);
          rental = parsed;
        }
        l.title = title;
        l.category = category;
        l.subject = subject;
        l.grade = grade;
        l.condition = condition;
        l.price = price;
        l.kind = kind;
        if (rental) {
          l.rentPrice = rental.rentPrice;
          l.rentPeriod = rental.rentPeriod;
          l.deposit = rental.deposit;
        } else {
          l.rentPrice = undefined;
          l.rentPeriod = undefined;
          l.deposit = undefined;
        }
        l.district = district;
        l.publisher = String(p.publisher || '—').trim() || '—';
        l.year = String(p.year || '').trim() || '—';
        l.desc = String(p.desc || '').trim();
        if (Array.isArray(p.photos)) {
          l.photos = (p.photos as unknown[]).filter((u): u is string => typeof u === 'string' && u.startsWith('http')).slice(0, 10);
        }
        l.color = String(p.color || l.color);
        return ok({ listing: listingView(l) });
      }
      case 'deleteListing': {
        const i = st.listings.findIndex((x) => x.id === String(p.id || ''));
        if (i < 0) return err('搵唔到呢件貨');
        if (!st.listings[i].mine) return err('得賣家先可以刪除');
        const id = st.listings[i].id;
        st.listings.splice(i, 1);
        // 連同呢件貨嘅傾偈一齊刪除
        const threadIds = new Set(st.threads.filter((t) => t.listingId === id).map((t) => t.id));
        st.threads = st.threads.filter((t) => t.listingId !== id);
        st.messages = st.messages.filter((m) => !threadIds.has(m.threadId));
        return ok({ deleted: true });
      }
      case 'markSold': {
        const l = st.listings.find((x) => x.id === String(p.id || ''));
        if (!l) return err('搵唔到呢件貨');
        if (!l.mine) return err('得賣家先可以標已售出');
        l.status = '已售出';
        return ok({ listing: listingView(l) });
      }
      case 'relist': {
        const l = st.listings.find((x) => x.id === String(p.id || ''));
        if (!l) return err('搵唔到呢件貨');
        if (!l.mine) return err('得賣家先可以重新上架');
        l.status = '有貨';
        return ok({ listing: listingView(l) });
      }
      case 'listThreads': {
        st.threads.forEach((t) => applyMeetupExpiry(st, t));
        return ok({ threads: st.threads.slice().sort((a, b) => b.createdAt - a.createdAt).map((t) => threadView(st, t)) });
      }
      case 'listUpcomingMeetups': {
        // 提醒係 derived，唔存：已確認 + 日期係今日或者聽日先出
        const items: { threadId: string; listingId: string; title: string; date: string; time: string; place: string; dayLabel: string; label: string }[] = [];
        for (const t of st.threads) {
          applyMeetupExpiry(st, t);
          const listing = st.listings.find((x) => x.id === t.listingId);
          const title = listing?.title || '已下架的貨品';
          if (t.meetup?.status === '已確認') {
            const dl = meetupDayLabel(t.meetup.date);
            if (dl === '今日' || dl === '聽日') {
              items.push({ threadId: t.id, listingId: t.listingId, title, date: t.meetup.date, time: t.meetup.time, place: t.meetup.place, dayLabel: dl, label: t.rental ? '借書面交' : '面交' });
            }
          }
          const rm = t.rental?.returnMeetup;
          if (rm?.status === '已確認') {
            const dl = meetupDayLabel(rm.date);
            if (dl === '今日' || dl === '聽日') {
              items.push({ threadId: t.id, listingId: t.listingId, title, date: rm.date, time: rm.time, place: rm.place, dayLabel: dl, label: '還書' });
            }
          }
        }
        items.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
        return ok({ meetups: items });
      }
      case 'getThread': {
        const listing = st.listings.find((x) => x.id === String(p.listingId || ''));
        if (!listing) return err('搵唔到呢件貨');
        if (listing.mine) return err('呢件係你放嘅貨，唔使同自己傾偈');
        let t = st.threads.find((x) => x.listingId === listing.id);
        if (t) {
          applyMeetupExpiry(st, t);
          // 已經有傾偈：借出咗嗰個就係租緊嗰個人，要畀佢入返嚟約還書
          if ((listing.kind || '出售') === '租借' && !t.rental && listing.rentPrice && listing.rentPeriod) {
            t.rental = { rentPrice: listing.rentPrice, deposit: listing.deposit ?? 0, period: listing.rentPeriod, dueDate: '', borrowedAt: null, returnMeetup: null, status: '未借出' };
          }
          return ok({ thread: threadView(st, t), meetupTip: MEETUP_TIP });
        }
        if (listing.status === '已售出') return err('呢件貨已經賣出');
        if (listing.status === '借出咗') return err('呢件貨借出咗，暫時租唔到');
        const isRental = (listing.kind || '出售') === '租借';
        t = {
          id: uid(), listingId: listing.id, buyer: '我', seller: listing.seller, createdAt: Date.now(), meetup: null,
          rental: isRental && listing.rentPrice && listing.rentPeriod
            ? { rentPrice: listing.rentPrice, deposit: listing.deposit ?? 0, period: listing.rentPeriod, dueDate: '', borrowedAt: null, returnMeetup: null, status: '未借出' }
            : null,
        };
        st.threads.push(t);
        return ok({ thread: threadView(st, t), meetupTip: MEETUP_TIP });
      }
      case 'deleteThread': {
        const i = st.threads.findIndex((x) => x.id === String(p.threadId || ''));
        if (i < 0) return err('搵唔到呢個傾偈');
        const id = st.threads[i].id;
        st.threads.splice(i, 1);
        st.messages = st.messages.filter((m) => m.threadId !== id);
        return ok({ deleted: true });
      }
      case 'sendMessage': {
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        const text = String(p.text || '').trim();
        if (!text) return err('請輸入訊息');
        if (text.length > 500) return err('訊息太長');
        st.messages.push({ id: uid(), threadId: t.id, sender: 'me', text, createdAt: Date.now() });
        return ok({ thread: threadView(st, t) });
      }
      case 'autoReply': {
        // 示範用：買家出咗訊息之後，賣家回一句就返件貨嚟講嘅嘢（科目、價錢），等個傾偈睇落有來有往
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        const msgs = st.messages.filter((m) => m.threadId === t.id).sort((a, b) => a.createdAt - b.createdAt);
        const last = msgs[msgs.length - 1];
        if (!last || last.sender !== 'me') return ok({ thread: threadView(st, t), replied: false });
        const listing = st.listings.find((x) => x.id === t.listingId);
        const sellerCount = msgs.filter((m) => m.sender === 'other').length;
        const isRental = listing && (listing.kind || '出售') === '租借' && listing.rentPrice && listing.rentPeriod;
        // 賣家提議（示範）：thread 未有任何面交提議、唔係租借、買家啱啱講到面交，賣家就提議聽日 15:32 + 嗰區第一個建議地點，買家撳確認或者拒絕
        if (!t.meetup && !isRental && listing && /面交|見面|幾時|邊日|聽日|今日|時間|幾點/.test(last.text)) {
          const place = (MEETUP_PLACES[listing.district] || [])[0] || '沙田站大堂';
          const tomorrow = new Date();
          tomorrow.setDate(tomorrow.getDate() + 1);
          const date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
          t.meetup = newProposal(date, '15:32', place, 'other');
          st.messages.push({ id: uid(), threadId: t.id, sender: 'other', text: `聽日 15:32，${place}面交得唔得？你確認咗我就留起件貨。`, createdAt: Date.now() });
          return ok({ thread: threadView(st, t), replied: true });
        }
        const replies = listing
          ? isRental
            ? [
                `呢本${listing.subject}書可以租，HK$${listing.rentPrice}／${listing.rentPeriod!.n}${listing.rentPeriod!.unit}，按金 HK$${listing.deposit ?? 0}。你想邊日面交？`,
                `租借係 HK$${listing.rentPrice}，${listing.district}附近面交得唔得？`,
                `冇問題，面交嗰陣睇下先都得，啱先畀租金同按金。`,
              ]
            : [
                `呢本${listing.subject}書仲有，HK$${listing.price}。你想邊日面交？`,
                `HK$${listing.price}，${listing.district}附近面交得唔得？`,
                `冇問題，面交嗰陣睇下先都得，啱先畀錢。`,
              ]
          : SELLER_REPLIES;
        const reply = replies[sellerCount % replies.length];
        st.messages.push({ id: uid(), threadId: t.id, sender: 'other', text: reply, createdAt: Date.now() });
        return ok({ thread: threadView(st, t), replied: true });
      }
      case 'proposeMeetup': {
        // 雙向確認：買家提議面交，狀態係「提議中」，唔係即刻約好；要等對方確認先成立
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        const m = validMeetup(p);
        if (!m.ok) return err(m.error);
        const r = upsertMeetupProposal(
          st,
          t,
          m,
          (when, place) => `你提議面交：${when}，${place}，等對方確認。`,
          (when, place) => `已改提議面交：${when}，${place}，等對方確認。`
        );
        if (!r.ok) return err(r.error);
        return ok({ thread: threadView(st, t) });
      }
      case 'respondMeetup': {
        // 回覆對方嘅提議：by 係邊個覆（'me' 係買家撳掣、'other' 係模擬賣家確認），唔可以覆自己提議嗰個
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        applyMeetupExpiry(st, t);
        const m = t.meetup;
        if (!m || m.status !== '提議中') return err('冇提議等緊確認');
        const by = String(p.by || '');
        if (by !== 'me' && by !== 'other') return err('未知回覆者');
        if (by === m.proposedBy) return err('唔可以回覆自己嘅提議');
        const when = meetupWhenText(m.date, m.time);
        if (p.accept === true) {
          m.status = '已確認';
          const listing = st.listings.find((x) => x.id === t.listingId);
          if (
            listing &&
            (listing.kind || '出售') === '租借' &&
            listing.rentPrice &&
            listing.rentPeriod &&
            (!t.rental || t.rental.status === '未借出')
          ) {
            // 租借：借書提議確認咗，先至正式借出
            if (!t.rental) {
              t.rental = { rentPrice: listing.rentPrice, deposit: listing.deposit ?? 0, period: listing.rentPeriod, dueDate: '', borrowedAt: null, returnMeetup: null, status: '未借出' };
            }
            const dueDate = rentalDueDate(new Date(`${m.date}T00:00:00`), listing.rentPeriod);
            t.rental = { rentPrice: listing.rentPrice, deposit: listing.deposit ?? 0, period: listing.rentPeriod, dueDate, borrowedAt: Date.now(), returnMeetup: null, status: '借出咗' };
            listing.status = '借出咗';
            pushSystem(st, t.id, `雙方已確認借書面交：${when}，${m.place}。還書日期 ${dueDate}，逾期會扣晒按金。記得去人多嘅公眾地方，面交先畀租金同按金。`);
          } else {
            pushSystem(st, t.id, `雙方已確認面交：${when}，${m.place}。記得去人多嘅公眾地方，面交先畀現金。`);
          }
        } else {
          m.status = '已拒絕';
          pushSystem(st, t.id, by === 'me' ? '你拒絕咗呢個提議，可以再約過。' : '對方拒絕咗呢個提議，可以再約過。');
        }
        return ok({ thread: threadView(st, t) });
      }
      case 'cancelMeetup': {
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        if (t.rental && t.rental.status === '借出咗') return err('已經借出，唔可以直接取消，要約還書');
        t.meetup = null;
        st.messages.push({ id: uid(), threadId: t.id, sender: 'system', text: '已取消今次約見，件貨繼續有貨。', createdAt: Date.now() });
        return ok({ thread: threadView(st, t) });
      }
      case 'confirmBorrow': {
        // 租借：買家提議借書面交，等對方確認先至正式借出（唔再一次過確認）
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        const listing = st.listings.find((x) => x.id === t.listingId);
        if (!listing) return err('搵唔到呢件貨');
        if ((listing.kind || '出售') !== '租借') return err('呢件貨唔係租借');
        if (listing.status !== '有貨') return err('呢件貨暫時租唔到');
        if (!listing.rentPrice || !listing.rentPeriod) return err('呢件租借貨資料唔齊');
        if (!t.rental) {
          t.rental = { rentPrice: listing.rentPrice, deposit: listing.deposit ?? 0, period: listing.rentPeriod, dueDate: '', borrowedAt: null, returnMeetup: null, status: '未借出' };
        }
        if (t.rental.status !== '未借出') return err('已經借出或者已歸還');
        const m = validMeetup(p);
        if (!m.ok) return err(m.error);
        const r = upsertMeetupProposal(
          st,
          t,
          m,
          (when, place) => `你提議借書面交：${when}，${place}，等對方確認。`,
          (when, place) => `已改借書提議：${when}，${place}，等對方確認。`
        );
        if (!r.ok) return err(r.error);
        return ok({ thread: threadView(st, t) });
      }
      case 'arrangeReturn': {
        // 還書：買家提議還書面交，等對方確認先至約好
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        if (!t.rental || t.rental.status !== '借出咗') return err('未借出，唔使約還書');
        const m = validMeetup(p);
        if (!m.ok) return err(m.error);
        const cur = t.rental.returnMeetup;
        if (cur && cur.status === '已確認') return err('已經約好還書');
        const when = meetupWhenText(m.date, m.time);
        if (cur && cur.status === '提議中') {
          if (cur.date === m.date && cur.time === m.time && cur.place === m.place) return ok({ thread: threadView(st, t) });
          cur.date = m.date;
          cur.time = m.time;
          cur.place = m.place;
          cur.proposedAt = Date.now();
          pushSystem(st, t.id, `已改還書提議：${when}，${m.place}，等對方確認。`);
          return ok({ thread: threadView(st, t) });
        }
        t.rental.returnMeetup = newProposal(m.date, m.time, m.place, 'me');
        pushSystem(st, t.id, `你提議還書：${when}，${m.place}，等對方確認。`);
        return ok({ thread: threadView(st, t) });
      }
      case 'respondReturn': {
        // 回覆對方嘅還書提議：by 係邊個覆，唔可以覆自己提議嗰個
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        applyMeetupExpiry(st, t);
        const rm = t.rental?.returnMeetup;
        if (!rm || rm.status !== '提議中') return err('冇還書提議等緊確認');
        const by = String(p.by || '');
        if (by !== 'me' && by !== 'other') return err('未知回覆者');
        if (by === rm.proposedBy) return err('唔可以回覆自己嘅提議');
        const when = meetupWhenText(rm.date, rm.time);
        if (p.accept === true) {
          rm.status = '已確認';
          pushSystem(st, t.id, `雙方已確認還書：${when}，${rm.place}。`);
        } else {
          rm.status = '已拒絕';
          pushSystem(st, t.id, by === 'me' ? '你拒絕咗還書提議，可以再約過。' : '對方拒絕咗還書提議，可以再約過。');
        }
        return ok({ thread: threadView(st, t) });
      }
      case 'cancelReturn': {
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        const rm = t.rental?.returnMeetup;
        if (!rm) return err('冇還書提議');
        if (rm.status === '已確認') return err('已經約好還書');
        t.rental!.returnMeetup = null;
        pushSystem(st, t.id, '已取消還書提議。');
        return ok({ thread: threadView(st, t) });
      }
      case 'confirmReturned': {
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        if (!t.rental) return err('呢個唔係租借');
        // 撳兩次只記一次：已經歸還就直接返而家狀態，唔再加訊息
        if (t.rental.status === '已歸還') return ok({ thread: threadView(st, t) });
        if (t.rental.status !== '借出咗') return err('未借出，唔可以確認歸還');
        if (!t.rental.returnMeetup || t.rental.returnMeetup.status !== '已確認') return err('未約好還書');
        t.rental.status = '已歸還';
        const listing = st.listings.find((x) => x.id === t.listingId);
        if (listing) listing.status = '有貨';
        st.messages.push({ id: uid(), threadId: t.id, sender: 'system', text: '已經還書，賣家確認收到，件貨重新上架。', createdAt: Date.now() });
        return ok({ thread: threadView(st, t) });
      }
      case 'cancelRental': {
        const t = st.threads.find((x) => x.id === String(p.threadId || ''));
        if (!t) return err('搵唔到呢個傾偈');
        if (!t.rental) return err('呢個唔係租借');
        if (t.rental.status === '借出咗') return err('已經借出，唔可以直接取消，要約還書');
        if (t.rental.status === '已歸還') return err('已經還咗書');
        t.meetup = null;
        t.rental.status = '未借出';
        t.rental.returnMeetup = null;
        st.messages.push({ id: uid(), threadId: t.id, sender: 'system', text: '已取消今次借書約見，件貨繼續有貨。', createdAt: Date.now() });
        return ok({ thread: threadView(st, t) });
      }
      default:
        return err('未知操作');
    }
  } catch (e) {
    return err('出錯，請再試一次');
  }
}
