// 二手教科書 — 示範數據（demo 級，放喺 server 記憶體，cold start 會 reset）
// 安全規則：淨係地區，唔係地址；賣家淨係顯示名；全版唔存、唔顯示電話號碼。

export type Category = '教科書' | '補充練習' | '歷屆試題' | '文具' | '個人筆記';
export type Condition = '全新' | '九成新' | '良好' | '一般';
export type ListingStatus = '有貨' | '已售出' | '借出咗';
export type ListingKind = '出售' | '租借';
export type RentUnit = '星期' | '月' | '學期';

export interface RentPeriod {
  n: number;
  unit: RentUnit;
}

export interface Listing {
  id: string;
  title: string;
  category: Category;
  subject: string;
  grade: string;
  publisher: string;
  year: string;
  condition: Condition;
  price: number;
  kind?: ListingKind; // 冇填就當出售（舊數據、localStorage 舊貨）
  rentPrice?: number;
  rentPeriod?: RentPeriod;
  deposit?: number;
  district: string;
  seller: string;
  status: ListingStatus;
  desc: string;
  photos: string[];
  color: string;
  mine: boolean;
  createdAt: number;
  views: number;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  sender: 'me' | 'other' | 'system';
  text: string;
  createdAt: number;
}

export type MeetupStatus = '提議中' | '已確認' | '已拒絕' | '已過期';

export interface Meetup {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  place: string;
  status: MeetupStatus;
  proposedBy: 'me' | 'other'; // 邊個提議：我（買家）定對方（賣家）
  proposedAt: number; // 提議發出嗰陣嘅 ms timestamp，24 小時過期用佢計
}

/** 面交提議有效期：24 小時 */
export const MEETUP_PROPOSAL_TTL_MS = 24 * 3600_000;

/** 提議係咪過期：提議中 + 發出超過 24 小時 */
export function isMeetupExpired(m: Meetup | null): boolean {
  if (!m || m.status !== '提議中') return false;
  return Date.now() - m.proposedAt > MEETUP_PROPOSAL_TTL_MS;
}

/** 面交日子 label：今日／聽日／12月30日／已過期（日子已過） */
export function meetupDayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return '已過期';
  if (diff === 0) return '今日';
  if (diff === 1) return '聽日';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 面交時間文字：12月30日 15:32 */
export function meetupWhenText(date: string, time: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return `${date} ${time}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${time}`;
}

/** 租借狀態：跟住傾偈行，唔經 App 收錢——租金同按金面交畀現金 */
export interface Rental {
  rentPrice: number; // 呢個租期嘅租金
  deposit: number; // 按金，可以係 0
  period: RentPeriod;
  dueDate: string; // 還書日期 YYYY-MM-DD，由借出日 + 租期計
  borrowedAt: number | null;
  returnMeetup: Meetup | null;
  status: '未借出' | '借出咗' | '已歸還' | '逾期';
}

export interface ChatThread {
  id: string;
  listingId: string;
  buyer: string;
  seller: string;
  createdAt: number;
  meetup: Meetup | null;
  rental: Rental | null;
}

/** 面交地點建議：每區得人多嘅公眾地方（車站大堂、圖書館、商場），唔係詳細地址 */
export const MEETUP_PLACES: Record<string, string[]> = {
  '屯門': ['屯門站大堂', '屯門市廣場', '屯門中央圖書館'],
  '元朗': ['元朗站大堂', 'YOHO MALL', '元朗中央圖書館'],
  '天水圍': ['天水圍站大堂', '天水圍圖書館', '頌富商場'],
  '荃灣': ['荃灣站大堂', '荃灣廣場', '荃灣圖書館'],
  '沙田': ['沙田站大堂', '新城市廣場', '沙田公共圖書館'],
  '大埔': ['大埔墟站大堂', '大埔超級城', '大埔中央圖書館'],
  '觀塘': ['觀塘站大堂', '觀塘廣場', 'apm'],
  '九龍城': ['九龍塘站大堂', '九龍城廣場', '九龍圖書館'],
  '油尖旺': ['旺角站大堂', '朗豪坊', '旺角圖書館'],
  '葵青': ['葵芳站大堂', '葵芳新都會廣場', '葵青圖書館'],
  '灣仔': ['灣仔站大堂', '灣仔圖書館', '合和商場'],
  '將軍澳': ['將軍澳站大堂', 'PopCorn', '將軍澳圖書館'],
};

export const CATEGORIES: Category[] = ['教科書', '補充練習', '歷屆試題', '文具', '個人筆記'];
export const SUBJECTS = ['中文', '英文', '數學', '科學', '歷史', '地理', '生物', '化學', '物理', '公民與社會發展', '電腦', '其他'];
export const GRADES = ['中一', '中二', '中三', '中四', '中五', '中六'];
export const DISTRICTS = ['屯門', '元朗', '天水圍', '荃灣', '沙田', '大埔', '觀塘', '九龍城', '油尖旺', '葵青', '灣仔', '將軍澳'];
export const CONDITIONS: Condition[] = ['全新', '九成新', '良好', '一般'];
export const MEETUP_TIP = '建議去人多嘅公眾地方交收，面交畀現金';

let n = 0;
export function uid(): string {
  n += 1;
  return `id-${Date.now().toString(36)}-${n}-${Math.random().toString(36).slice(2, 7)}`;
}

/** 相對時間：剛剛／5 分鐘前／3 小時前／2 日前／1 個月前 */
export function timeAgo(ts: number): string {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return '剛剛';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} 分鐘前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小時前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} 日前`;
  return `${Math.floor(d / 30)} 個月前`;
}

/** 頭像字母：英文字母取首字母大寫，中文取第一個字 */
export function avatarLetter(name: string): string {
  const ch = name.trim().charAt(0);
  if (!ch) return '？';
  return /[A-Za-z]/.test(ch) ? ch.toUpperCase() : ch;
}

/** 建議租金：每星期書價 5%、每月 15%、每學期 30%，再乘埋租期長度，四捨五入到最接近 $5，最少 $5 */
export function suggestedRent(price: number, period: RentPeriod): number {
  const rate = period.unit === '星期' ? 0.05 : period.unit === '月' ? 0.15 : 0.3;
  return Math.max(5, Math.round((price * rate * period.n) / 5) * 5);
}

/** 租期文字：4 星期／1 個月／1 個學期 */
export function rentPeriodLabel(p: RentPeriod): string {
  if (p.unit === '學期') return p.n > 1 ? `${p.n} 個學期` : '1 個學期';
  if (p.unit === '月') return `${p.n} 個月`;
  return `${p.n} 星期`;
}

/** 還書日期：借出日 + 租期（一個學期約 5 個月） */
export function rentalDueDate(from: Date, period: RentPeriod): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  if (period.unit === '星期') d.setDate(d.getDate() + period.n * 7);
  else if (period.unit === '月') d.setMonth(d.getMonth() + period.n);
  else d.setMonth(d.getMonth() + period.n * 5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 逾期日數：今日過咗 dueDate 幾多日，未逾期就 0 */
export function overdueDays(dueDate: string): number {
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((today.getTime() - due.getTime()) / 86400000));
}

type Seed = Omit<Listing, 'id' | 'createdAt' | 'mine'> & { ageHours: number };

const seed: Seed[] = [
  { title: '新編中國語文（中三）', category: '教科書', subject: '中文', grade: '中三', publisher: '啟思', year: '2023', condition: '九成新', price: 60, district: '屯門', seller: '阿怡', status: '有貨', desc: '中三嗰陣買嘅，上堂冇寫過嘢，書脊完好，角位少少摺。升中四用唔着，放俾有需要嘅同學。', color: '#A64B32', views: 86, photos: ['https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&q=80&auto=format&fit=crop'], ageHours: 26 },
  { title: 'Longman English（中四）', category: '教科書', subject: '英文', grade: '中四', publisher: '培生', year: '2024', condition: '良好', price: 80, district: '沙田', seller: 'Jason', status: '有貨', desc: '有少少筆記喺課文隔籬，唔影響睇，單字表嗰幾頁畫咗重點。想換新版所以放出嚟。', color: '#96690F', views: 143, photos: ['https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&q=80&auto=format&fit=crop'], ageHours: 5 },
  { title: '牛津數學（中二）', category: '教科書', subject: '數學', grade: '中二', publisher: '牛津', year: '2023', condition: '九成新', price: 50, district: '元朗', seller: '阿欣', status: '有貨', desc: '練習做咗一半，答案齊晒，錯題有紅筆改正。書況幾好，冇爛頁冇水漬。', color: '#5B6B3A', views: 64, photos: ['https://images.unsplash.com/photo-1509228468518-180dd4864904?w=800&q=80&auto=format&fit=crop'], ageHours: 50 },
  { title: '新編科學（中一）', category: '教科書', subject: '科學', grade: '中一', publisher: '啟思', year: '2024', condition: '全新', price: 70, district: '荃灣', seller: '小文', status: '有貨', desc: '買多咗一本，全新未開過，連膠套都未拆。屋企人買重咗，平放。', color: '#5B6B3A', views: 112, photos: ['https://images.unsplash.com/photo-1588072432836-e10032774350?w=800&q=80&auto=format&fit=crop'], ageHours: 2 },
  { title: 'DSE 數學操練（中五）', category: '補充練習', subject: '數學', grade: '中五', publisher: '名創', year: '2024', condition: '良好', price: 45, district: '觀塘', seller: '阿傑', status: '有貨', desc: '做咗頭三課，其餘全空白，附詳細答案。操練量夠多，啱想追進度嘅同學。', color: '#7A4A2B', views: 97, photos: ['https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=800&q=80&auto=format&fit=crop'], ageHours: 80 },
  { title: '英文文法練習（中三）', category: '補充練習', subject: '英文', grade: '中三', publisher: '培生', year: '2023', condition: '一般', price: 25, district: '九龍城', seller: '阿珊', status: '有貨', desc: '有啲摺角同原子筆跡，但內容齊晒，文法表嗰頁仲好新。平放，啱唔介意書況嘅同學。', color: '#96690F', views: 41, photos: ['https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&q=80&auto=format&fit=crop'], ageHours: 150 },
  { title: 'DSE 數學歷屆試題 2019–2024', category: '歷屆試題', subject: '數學', grade: '中六', publisher: '名創', year: '2024', condition: '九成新', price: 90, district: '沙田', seller: '阿明', status: '有貨', desc: '連答案詳解，歷屆試題齊晒，啱溫 DSE。自己做咗兩年，marking 嗰啲都係鉛筆，可以擦走。', color: '#5B6B3A', views: 210, photos: ['https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=800&q=80&auto=format&fit=crop'], ageHours: 10 },
  { title: '中文卷一歷屆試題（中六）', category: '歷屆試題', subject: '中文', grade: '中六', publisher: '啟思', year: '2024', condition: '良好', price: 65, district: '將軍澳', seller: '阿琪', status: '有貨', desc: '做過兩年，其餘未做，範文嗰部分冇寫過嘢。閱讀理解想操多啲嘅話呢本好啱。', color: '#A64B32', views: 78, photos: ['https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80&auto=format&fit=crop'], ageHours: 30 },
  { title: 'Casio fx-50FH II 計數機', category: '文具', subject: '其他', grade: '中四', publisher: 'Casio', year: '2024', condition: '全新', price: 120, district: '屯門', seller: '阿豪', status: '有貨', desc: '全新未拆，考 DSE 用得，連說明書同埋盒。學校指定型號，買多咗一部。', color: '#7A4A2B', views: 187, photos: ['https://images.unsplash.com/photo-1456406644174-8ddd4cd52a06?w=800&q=80&auto=format&fit=crop'], ageHours: 200 },
  { title: '文件夾套裝（五個）', category: '文具', subject: '其他', grade: '中一', publisher: '—', year: '2024', condition: '全新', price: 30, district: '灣仔', seller: '阿雪', status: '有貨', desc: '五個唔同色，全新未用，A4 size，厚身唔易爛。一次過買多咗，分科用啱晒。', color: '#96690F', views: 33, photos: ['https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&q=80&auto=format&fit=crop'], ageHours: 300 },
  { title: '新編歷史（中四）', category: '教科書', subject: '歷史', grade: '中四', publisher: '牛津', year: '2023', condition: '良好', price: 55, district: '大埔', seller: '阿峰', status: '有貨', desc: '有螢光筆記，唔多，重點位先有。時間線嗰幾頁好有用，溫書慳返唔少時間。', color: '#7A4A2B', views: 52, photos: ['https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=800&q=80&auto=format&fit=crop'], ageHours: 60 },
  { title: '新編生物（中五）', category: '教科書', subject: '生物', grade: '中五', publisher: '培生', year: '2024', condition: '九成新', price: 95, district: '油尖旺', seller: '阿恩', status: '有貨', desc: '書況好好，冇爛頁，圖表嗰啲冇寫過嘢。生物要背嘅嘢多，呢本編排幾清晰。', color: '#5B6B3A', views: 129, photos: ['https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=800&q=80&auto=format&fit=crop'], ageHours: 15 },
  { title: '化學操練（中六）', category: '補充練習', subject: '化學', grade: '中六', publisher: '名創', year: '2024', condition: '良好', price: 40, district: '葵青', seller: '阿諾', status: '有貨', desc: '附答案，啱最後衝刺。做咗大概三分一，計數題嗰部分仲係空白。', color: '#7A4A2B', views: 58, photos: ['https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=800&q=80&auto=format&fit=crop'], ageHours: 120 },
  { title: '英文卷二歷屆試題（中六）', category: '歷屆試題', subject: '英文', grade: '中六', publisher: '培生', year: '2024', condition: '九成新', price: 70, district: '天水圍', seller: '阿婷', status: '有貨', desc: '連範文，寫作必備。範文嗰幾頁冇筆跡，可以照住學結構。', color: '#96690F', views: 91, photos: ['https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=800&q=80&auto=format&fit=crop'], ageHours: 8 },
  { title: '新編地理（中二）', category: '教科書', subject: '地理', grade: '中二', publisher: '啟思', year: '2023', condition: '良好', price: 35, district: '荃灣', seller: '阿朗', status: '已售出', desc: '已經賣出，留返做記錄。', color: '#7A4A2B', views: 44, photos: ['https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=800&q=80&auto=format&fit=crop'], ageHours: 400 },
  { title: '物理練習（中五）', category: '補充練習', subject: '物理', grade: '中五', publisher: '名創', year: '2024', condition: '良好', price: 38, district: '屯門', seller: '阿謙', status: '有貨', desc: '力學嗰章做咗一半，電學未掂過。題目有分程度，由淺入深，啱打底。', color: '#5B6B3A', views: 47, photos: ['https://images.unsplash.com/photo-1524578271613-d550eacf6090?w=800&q=80&auto=format&fit=crop'], ageHours: 3 },
  { title: '公民與社會發展（中四）', category: '教科書', subject: '公民與社會發展', grade: '中四', publisher: '啟思', year: '2024', condition: '九成新', price: 65, district: '沙田', seller: '阿晴', status: '有貨', desc: '新版課本，時事例子嗰啲有畫重點，唔多。升中五轉咗選修，放出嚟。', color: '#A64B32', views: 73, photos: ['https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&q=80&auto=format&fit=crop'], ageHours: 20 },
  { title: '電腦科 Python 入門（中三）', category: '教科書', subject: '電腦', grade: '中三', publisher: '培生', year: '2023', condition: '良好', price: 50, district: '荃灣', seller: 'Kelvin', status: '有貨', desc: '跟住做過幾個小練習，code 嗰啲係鉛筆寫，擦得走。啱第一次學寫程式嘅同學。', color: '#7A4A2B', views: 88, photos: ['https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800&q=80&auto=format&fit=crop'], ageHours: 45 },
  { title: '生物歷屆試題（中六）', category: '歷屆試題', subject: '生物', grade: '中六', publisher: '名創', year: '2024', condition: '九成新', price: 75, district: '觀塘', seller: '阿盈', status: '有貨', desc: '近五年試題齊晒，連評分標準。實驗題嗰部分做過兩年，其餘空白。', color: '#5B6B3A', views: 105, photos: ['https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&q=80&auto=format&fit=crop'], ageHours: 90 },
  { title: '化學教科書（中五）', category: '教科書', subject: '化學', grade: '中五', publisher: '牛津', year: '2023', condition: '一般', price: 30, district: '元朗', seller: '阿強', status: '有貨', desc: '書脊有少少甩，但內頁齊晒冇爛。平放，啱想慳錢嘅同學，內容同新版差唔多。', color: '#96690F', views: 29, photos: ['https://images.unsplash.com/photo-1554475901-4538ddfbccc2?w=800&q=80&auto=format&fit=crop'], ageHours: 140 },
  { title: '地理操練（中四）', category: '補充練習', subject: '地理', grade: '中四', publisher: '啟思', year: '2024', condition: '九成新', price: 42, district: '大埔', seller: '阿樂', status: '有貨', desc: '地圖題操練幾多，附參考答案。做咗幾課，圖表嗰啲仲好新淨。', color: '#5B6B3A', views: 36, photos: ['https://images.unsplash.com/photo-1476275466078-4007374efbbe?w=800&q=80&auto=format&fit=crop'], ageHours: 180 },
  { title: '科學實驗文具套裝', category: '文具', subject: '其他', grade: '中一', publisher: '—', year: '2024', condition: '全新', price: 45, district: '九龍城', seller: '阿芯', status: '有貨', desc: '量杯、試管架、護目鏡一套，全新未用。科學堂指定要買，買多咗一套。', color: '#7A4A2B', views: 61, photos: ['https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=800&q=80&auto=format&fit=crop'], ageHours: 240 },
  { title: '歷史歷屆試題（中六）', category: '歷屆試題', subject: '歷史', grade: '中六', publisher: '培生', year: '2024', condition: '良好', price: 60, district: '將軍澳', seller: '阿哲', status: '有貨', desc: '連答題框架，論述題嗰部分好有用。做過一年，答案用鉛筆寫，可以擦。', color: '#96690F', views: 69, photos: ['https://images.unsplash.com/photo-1512314889357-e157c22f938d?w=800&q=80&auto=format&fit=crop'], ageHours: 320 },
  { title: '英文閱讀理解練習（中二）', category: '補充練習', subject: '英文', grade: '中二', publisher: '牛津', year: '2023', condition: '九成新', price: 35, district: '天水圍', seller: '阿嘉', status: '有貨', desc: '每篇有題目同答案，閱讀速度練得到。做咗頭幾篇，其餘空白，啱想練閱讀嘅同學。', color: '#5B6B3A', views: 54, photos: ['https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=800&q=80&auto=format&fit=crop'], ageHours: 500 },
];

/** 租借 seed 貨：唔同科目、唔同租期，其中一件按金 $0 */
const rentalSeed: Seed[] = [
  { title: '新編英文（中四）', category: '教科書', subject: '英文', grade: '中四', publisher: '朗文', year: '2024', condition: '九成新', price: 85, district: '沙田', seller: '阿珊', status: '有貨', desc: '成個學期用完，放租借俾下屆同學。書況好，課文隔籬少少筆記。', color: '#96690F', views: 41, photos: ['https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&q=80&auto=format&fit=crop'], ageHours: 12, kind: '租借', rentPrice: 15, rentPeriod: { n: 1, unit: '月' }, deposit: 50 },
  { title: '新編數學（中三）', category: '教科書', subject: '數學', grade: '中三', publisher: '牛津', year: '2023', condition: '良好', price: 60, district: '大埔', seller: '阿樂', status: '有貨', desc: '租一個星期溫測驗都得，唔收按金。練習做咗一半，答案齊晒。', color: '#5B6B3A', views: 33, photos: ['https://images.unsplash.com/photo-1509228468518-180dd4864904?w=800&q=80&auto=format&fit=crop'], ageHours: 30, kind: '租借', rentPrice: 5, rentPeriod: { n: 1, unit: '星期' }, deposit: 0 },
  { title: '新編生物（中五）', category: '教科書', subject: '生物', grade: '中五', publisher: '培生', year: '2024', condition: '九成新', price: 95, district: '油尖旺', seller: '阿儀', status: '有貨', desc: '成個學期租，圖表嗰啲冇寫過嘢，啱想慳錢嘅同學。', color: '#5B6B3A', views: 27, photos: ['https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=800&q=80&auto=format&fit=crop'], ageHours: 48, kind: '租借', rentPrice: 30, rentPeriod: { n: 1, unit: '學期' }, deposit: 95 },
  { title: '歷史歷屆試題（中六）', category: '歷屆試題', subject: '歷史', grade: '中六', publisher: '培生', year: '2024', condition: '良好', price: 60, district: '將軍澳', seller: '阿敏', status: '有貨', desc: '租四個星期衝 DSE，論述題框架嗰部分好有用。', color: '#96690F', views: 19, photos: ['https://images.unsplash.com/photo-1512314889357-e157c22f938d?w=800&q=80&auto=format&fit=crop'], ageHours: 70, kind: '租借', rentPrice: 10, rentPeriod: { n: 4, unit: '星期' }, deposit: 30 },
  { title: '化學操練（中六）', category: '補充練習', subject: '化學', grade: '中六', publisher: '名創', year: '2024', condition: '良好', price: 40, district: '葵青', seller: '阿威', status: '有貨', desc: '租一個月做埋剩低三分二，附答案，啱最後衝刺。', color: '#7A4A2B', views: 22, photos: ['https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=800&q=80&auto=format&fit=crop'], ageHours: 100, kind: '租借', rentPrice: 5, rentPeriod: { n: 1, unit: '月' }, deposit: 20 },
];

/** 個人筆記 seed 貨：一件賣、一件租，排喺租借貨之後 */
const notesSeed: Seed[] = [
  { title: '數學精讀筆記（中五）', category: '個人筆記', subject: '數學', grade: '中五', publisher: '—', year: '2024', condition: '九成新', price: 40, district: '沙田', seller: '阿盈', status: '有貨', desc: '自己上堂抄嘅精讀筆記，重點同錯題整理晒，字跡清晰，連埋公式表。溫 DSE 嗰陣靠佢追返進度。', color: '#5B6B3A', views: 58, photos: ['https://images.pexels.com/photos/30539345/pexels-photo-30539345.jpeg?auto=compress&cs=tinysrgb&w=800', 'https://images.pexels.com/photos/6238002/pexels-photo-6238002.jpeg?auto=compress&cs=tinysrgb&w=800'], ageHours: 18 },
  { title: '中文寫作筆記（中六）', category: '個人筆記', subject: '中文', grade: '中六', publisher: '—', year: '2024', condition: '良好', price: 50, district: '屯門', seller: '阿晴', status: '有貨', desc: '上堂心得整理，範文結構同好詞好句都有，租一個月溫寫作卷啱晒。', color: '#A64B32', views: 34, photos: ['https://images.pexels.com/photos/7594480/pexels-photo-7594480.jpeg?auto=compress&cs=tinysrgb&w=800', 'https://images.pexels.com/photos/8652316/pexels-photo-8652316.jpeg?auto=compress&cs=tinysrgb&w=800'], ageHours: 26, kind: '租借', rentPrice: 10, rentPeriod: { n: 1, unit: '月' }, deposit: 20 },
];

export interface State {
  listings: Listing[];
  threads: ChatThread[];
  messages: ChatMessage[];
}

let state: State | null = null;

export function getState(): State {
  if (state) return state;
  const now = Date.now();
  const listings: Listing[] = seed.map((s, i) => {
    const { ageHours, ...rest } = s;
    return {
      ...rest,
      kind: rest.kind || '出售',
      id: `L${String(i + 1).padStart(2, '0')}`,
      createdAt: now - ageHours * 3600_000,
      mine: false,
    };
  });
  // 租借 seed 貨，排喺出售貨之後
  rentalSeed.forEach((s, i) => {
    const { ageHours, ...rest } = s;
    listings.push({
      ...rest,
      kind: '租借',
      id: `L${String(seed.length + i + 1).padStart(2, '0')}`,
      createdAt: now - ageHours * 3600_000,
      mine: false,
    });
  });
  // 個人筆記 seed 貨，排喺租借貨之後
  notesSeed.forEach((s, i) => {
    const { ageHours, ...rest } = s;
    listings.push({
      ...rest,
      kind: rest.kind || '出售',
      id: `L${String(seed.length + rentalSeed.length + i + 1).padStart(2, '0')}`,
      createdAt: now - ageHours * 3600_000,
      mine: false,
    });
  });
  // 示範用戶自己放嘅一件貨，等「我的」唔係空
  listings.push({
    id: 'L32', title: 'Longman English（中三）', category: '教科書', subject: '英文', grade: '中三',
    publisher: '培生', year: '2024', condition: '九成新', price: 55, district: '屯門', seller: '我',
    status: '有貨', kind: '出售', desc: '自己放嘅示範貨，用嚟試標已售出同重新上架。', photos: ['https://images.unsplash.com/photo-1517842645767-c639042777db?w=800&q=80&auto=format&fit=crop'], color: '#96690F',
    mine: true, createdAt: now, views: 12,
  });
  // 一條示範傾偈，等「傾偈」唔係空
  const thread: ChatThread = { id: 'T01', listingId: 'L07', buyer: '我', seller: '阿明', createdAt: now - 7200_000, meetup: null, rental: null };
  const messages: ChatMessage[] = [
    { id: 'M01', threadId: 'T01', sender: 'me', text: '你好，呢本 DSE 數學歷屆試題仲有冇？', createdAt: now - 7200_000 },
    { id: 'M02', threadId: 'T01', sender: 'other', text: '有呀，仲喺度。你想幾時面交？', createdAt: now - 7100_000 },
  ];
  state = { listings, threads: [thread], messages };
  return state;
}

export function listingView(l: Listing): Listing {
  // 舊數據（例如 localStorage 入面未有 kind 嗰啲）一律當出售
  return { ...l, kind: l.kind || '出售' };
}

export interface SearchParams {
  q?: string;
  category?: string;
  subject?: string;
  grade?: string;
  district?: string;
  condition?: string;
  seller?: string;
  kind?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  sort?: 'newest' | 'price-asc' | 'price-desc';
}

/** 瀏覽／搜尋：預設只顯示有貨（已售出、借出咗唔會出現喺瀏覽同搜尋結果，詳情頁同「我的」照睇到） */
export function searchListings(st: State, p: SearchParams): Listing[] {
  const kw = (p.q || '').trim().toLowerCase();
  const sort = p.sort || 'newest';
  const list = st.listings
    .filter((l) => {
      if (l.status !== '有貨') return false;
      if (p.kind && p.kind !== '全部' && (l.kind || '出售') !== p.kind) return false;
      if (p.category && l.category !== p.category) return false;
      if (p.subject && l.subject !== p.subject) return false;
      if (p.grade && l.grade !== p.grade) return false;
      if (p.district && l.district !== p.district) return false;
      if (p.condition && l.condition !== p.condition) return false;
      if (p.seller && l.seller !== p.seller) return false;
      if (p.priceMin != null && l.price < p.priceMin) return false;
      if (p.priceMax != null && l.price > p.priceMax) return false;
      if (
        kw &&
        !(l.title.toLowerCase().includes(kw) || l.subject.toLowerCase().includes(kw) || l.publisher.toLowerCase().includes(kw) || l.desc.toLowerCase().includes(kw))
      )
        return false;
      return true;
    });
  if (sort === 'price-asc') list.sort((a, b) => a.price - b.price || b.createdAt - a.createdAt);
  else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price || b.createdAt - a.createdAt);
  else list.sort((a, b) => b.createdAt - a.createdAt);
  return list.map(listingView);
}

export function threadView(st: State, t: ChatThread) {
  const listing = st.listings.find((l) => l.id === t.listingId);
  const msgs = st.messages.filter((m) => m.threadId === t.id).sort((a, b) => a.createdAt - b.createdAt);
  return { ...t, listing: listing ? listingView(listing) : null, messages: msgs, lastMessage: msgs.length ? msgs[msgs.length - 1].text : '' };
}

/** 讀 thread 嗰陣即場計過期（lazy expiry，冇 cron）：提議中 + 超過 24 小時 → 已過期 + 補一句系統訊息（每條提議只補一次） */
export function applyMeetupExpiry(st: State, t: ChatThread): void {
  const expire = (m: Meetup | null, text: string) => {
    if (m && m.status === '提議中' && Date.now() - m.proposedAt > MEETUP_PROPOSAL_TTL_MS) {
      m.status = '已過期';
      st.messages.push({ id: uid(), threadId: t.id, sender: 'system', text, createdAt: Date.now() });
    }
  };
  expire(t.meetup, '提議已過期，可以再約過。');
  if (t.rental) expire(t.rental.returnMeetup, '還書提議已過期，可以再約過。');
}
