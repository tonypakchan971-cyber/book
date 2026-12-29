'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Category, Condition, Listing, ListingKind, RentUnit } from '@/lib/store';
import { suggestedRent, rentPeriodLabel } from '@/lib/store';
import { call, type Meta } from '@/lib/api';
import { loadMyListings, saveMyListing, updateMyListing } from '@/lib/myListings';
import ListingCard from '@/components/ListingCard';
import { CameraIcon, CloseIcon, ImageIcon } from '@/components/icons';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { MOTION_EASE, STEP_SLIDE_PX, STEP_SLIDE_S, STEP_FIELD_RISE_PX, STEP_FIELD_STAGGER_S, STEP_FIELD_S, PROGRESS_BAR_SPRING, BTN_TAP_SCALE, BTN_TAP_SPRING } from '@/lib/motion';
import { useDropzone } from 'react-dropzone';
import * as Accordion from '@radix-ui/react-accordion';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const DRAFT_KEY = 'sell-draft';
const MAX_PHOTOS = 10;
const STEP_NAMES = ['影相', '係咩書', '點賣', '收尾'];
const NAV_LOCK_MS = 650;

interface Draft {
  title: string;
  category: Category;
  subject: string;
  grade: string;
  condition: Condition;
  price: string;
  district: string;
  publisher: string;
  year: string;
  desc: string;
  photos: string[];
  kind: ListingKind;
  rentPrice: string;
  rentN: string;
  rentUnit: RentUnit;
  deposit: string;
  step: number;
}

const EMPTY_DRAFT: Draft = {
  title: '',
  category: '教科書',
  subject: '中文',
  grade: '中一',
  condition: '九成新',
  price: '',
  district: '屯門',
  publisher: '',
  year: '',
  desc: '',
  photos: [],
  kind: '出售',
  rentPrice: '',
  rentN: '1',
  rentUnit: '月',
  deposit: '',
  step: 0,
};

function loadDraft(): Draft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? { ...EMPTY_DRAFT, ...parsed } : null;
  } catch {
    return null;
  }
}

function clampStep(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.min(3, Math.max(0, Math.floor(v)));
}

/** 未上傳完嘅相：揀咗即刻有本地縮圖（object URL），上傳緊嗰陣有真實進度；失敗可以再試。唔寫入草稿，唔參與拖拽調位 */
interface PendingPhoto {
  id: string;
  localUrl: string;
  file: File;
  progress: number; // 0–100，真實上傳進度
  status: 'uploading' | 'failed';
  error?: string;
}

/** 單張相上傳去 Vercel Blob（經 /api/upload），返 Blob URL；用 XMLHttpRequest 先有真實 upload 進度（fetch 冇） */
function uploadSingle(
  file: File,
  onProgress: (pct: number) => void,
  onXhr: (xhr: XMLHttpRequest) => void
): Promise<{ ok: true; url: string } | { ok: false; error: string; cancelled?: boolean }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    onXhr(xhr);
    xhr.open('POST', '/api/upload');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      const j = xhr.response as { ok?: boolean; urls?: string[]; error?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && j && j.ok && Array.isArray(j.urls) && j.urls[0]) {
        resolve({ ok: true, url: j.urls[0] });
      } else {
        resolve({ ok: false, error: (j && j.error) || '上傳失敗，請再試一次' });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: '上傳失敗，請檢查網絡再試一次' });
    xhr.onabort = () => resolve({ ok: false, error: '', cancelled: true });
    const fd = new FormData();
    fd.append('files', file);
    xhr.send(fd);
  });
}

/** 頂部進度：淨係顯示而家呢步個名 + 一條幼進度條（填充跟住步數彈）；唔顯示其他步嘅名，唔顯示「1 / 4」呢啲數字 */
function StepProgress({ step }: { step: number }) {
  const reduceMotion = useReducedMotion();
  const pct = ((step + 1) / 4) * 100;
  return (
    <div className="step-progress" aria-label="放貨進度">
      <p className="step-progress-name">{STEP_NAMES[step]}</p>
      <div className="step-bar" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={4}>
        <motion.div
          className="step-bar-fill"
          initial={{ width: '0%' }}
          animate={{ width: `${pct}%` }}
          transition={reduceMotion ? { duration: 0 } : PROGRESS_BAR_SPRING}
        />
      </div>
    </div>
  );
}

/** 每步入面嘅格：入場逐格浮入（fade + 上升，隔 35ms）；減弱動態嗰陣即刻出 */
function StepField({ index, children }: { index: number; children: React.ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="field"
      initial={reduceMotion ? false : { opacity: 0, y: STEP_FIELD_RISE_PX }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { delay: index * STEP_FIELD_STAGGER_S, duration: STEP_FIELD_S, ease: MOTION_EASE }}
    >
      {children}
    </motion.div>
  );
}

/** 放貨相片縮圖：拖得郁調位（第一張係封面），上下掣留返做鍵盤／無障礙後備 */
function SortablePhotoThumb({
  src,
  index,
  total,
  onMove,
  onRemove,
}: {
  src: string;
  index: number;
  total: number;
  onMove: (i: number, dir: 1 | -1) => void;
  onRemove: (i: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: src });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : undefined }}
      className={`photo-thumb${isDragging ? ' dragging' : ''}`}
      {...attributes}
      {...listeners}
    >
      <img src={src} alt={`第 ${index + 1} 張相`} />
      <span className="photo-num">{index + 1}</span>
      <div className="photo-tools">
        <button type="button" aria-label={`第 ${index + 1} 張相向前移`} disabled={index === 0} onClick={() => onMove(index, -1)}>
          ←
        </button>
        <button type="button" aria-label={`第 ${index + 1} 張相向後移`} disabled={index === total - 1} onClick={() => onMove(index, 1)}>
          →
        </button>
        <button type="button" aria-label={`刪除第 ${index + 1} 張相`} onClick={() => onRemove(index)}>
          ✕
        </button>
      </div>
    </div>
  );
}

/** 未上傳完嘅相縮圖：即刻見到本地相，上面有真實進度圈 + %；失敗嗰陣有得再試，隨時撳 ✕ 取消。唔參與拖拽調位 */
function PendingPhotoThumb({
  item,
  index,
  onRetry,
  onCancel,
}: {
  item: PendingPhoto;
  index: number;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const pct = Math.round(item.progress);
  const failed = item.status === 'failed';
  const R = 26;
  const C = 2 * Math.PI * R;
  return (
    <div
      className="photo-thumb pending"
      aria-label={failed ? `第 ${index + 1} 張相上傳失敗` : `第 ${index + 1} 張相上傳緊 ${pct}%`}
    >
      <img src={item.localUrl} alt={`第 ${index + 1} 張相`} />
      <span className="photo-num">{index + 1}</span>
      <div className="photo-progress" aria-hidden="true">
        <svg viewBox="0 0 64 64" className="photo-ring">
          <circle cx="32" cy="32" r={R} className="photo-ring-bg" />
          <circle
            cx="32"
            cy="32"
            r={R}
            className="photo-ring-fg"
            strokeDasharray={C.toFixed(1)}
            strokeDashoffset={(C * (1 - pct / 100)).toFixed(1)}
          />
        </svg>
        <span className="photo-pct">{failed ? '失敗' : `${pct}%`}</span>
      </div>
      <div className="photo-tools">
        {failed && (
          <button type="button" aria-label={`再試上傳第 ${index + 1} 張相`} onClick={onRetry}>
            ↻
          </button>
        )}
        <button
          type="button"
          aria-label={failed ? `刪除第 ${index + 1} 張相` : `取消上傳第 ${index + 1} 張相`}
          onClick={onCancel}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export default function Sell() {
  const router = useRouter();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLoaded, setEditLoaded] = useState(false);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [highestStep, setHighestStep] = useState(0);
  const navLockRef = useRef(false);
  const navLockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastErrorsRef = useRef<Record<string, string>>({});
  const reduceMotion = useReducedMotion();
  const [fTitle, setFTitle] = useState('');
  const [fCategory, setFCategory] = useState<Category>('教科書');
  const [fSubject, setFSubject] = useState('中文');
  const [fGrade, setFGrade] = useState('中一');
  const [fCondition, setFCondition] = useState<Condition>('九成新');
  const [fPrice, setFPrice] = useState('');
  const [fKind, setFKind] = useState<ListingKind>('出售');
  const [fRentPrice, setFRentPrice] = useState('');
  const [fRentN, setFRentN] = useState('1');
  const [fRentUnit, setFRentUnit] = useState<RentUnit>('月');
  const [fDeposit, setFDeposit] = useState('');
  const [fDistrict, setFDistrict] = useState('屯門');
  const [fPublisher, setFPublisher] = useState('');
  const [fYear, setFYear] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fPhotos, setFPhotos] = useState<string[]>([]);
  // 未上傳完嘅相（本地縮圖 + 真實進度）：state  driving 畫面，ref 俾上傳 queue 嗰陣讀最新值
  const [pendingPhotos, setPendingPhotosState] = useState<PendingPhoto[]>([]);
  const pendingRef = useRef<PendingPhoto[]>([]);
  const setPending = (next: PendingPhoto[] | ((prev: PendingPhoto[]) => PendingPhoto[])) => {
    const resolved = typeof next === 'function' ? (next as (prev: PendingPhoto[]) => PendingPhoto[])(pendingRef.current) : next;
    pendingRef.current = resolved;
    setPendingPhotosState(resolved);
  };
  const pendingXhrRef = useRef(new Map<string, XMLHttpRequest>());
  const queueActiveRef = useRef(false);
  // 「仲上傳緊」係由 pending 狀態計出嚟，唔係另一個 state：下一步／放上架撳唔撳得照呢個
  const uploading = pendingPhotos.some((p) => p.status === 'uploading');
  const [uploadError, setUploadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [draftSaved, setDraftSaved] = useState(false);
  const [showOptionals, setShowOptionals] = useState(false);
  const [priceHint, setPriceHint] = useState('');
  const [dupWarning, setDupWarning] = useState<Listing | null>(null);

  useEffect(() => {
    call('meta').then((r) => {
      if (r.ok) setMeta(r);
    });
  }, []);

  useEffect(
    () => () => {
      if (navLockTimer.current) clearTimeout(navLockTimer.current);
    },
    []
  );

  // 離開呢頁嗰陣：停晒未上傳完嘅相，收返本地縮圖嘅 object URL
  useEffect(
    () => () => {
      pendingRef.current.forEach((p) => URL.revokeObjectURL(p.localUrl));
      pendingXhrRef.current.forEach((xhr) => xhr.abort());
    },
    []
  );

  // 編輯模式 ?edit=<id>：由「我的」入嚟，預填原本資料；唔係編輯就還原草稿
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get('edit');
    if (!id) {
      const d = loadDraft();
      if (d) {
        setFTitle(d.title);
        setFCategory(d.category);
        setFSubject(d.subject);
        setFGrade(d.grade);
        setFCondition(d.condition);
        setFPrice(d.price);
        setFKind(d.kind === '租借' ? '租借' : '出售');
        setFRentPrice(d.rentPrice || '');
        setFRentN(d.rentN || '1');
        setFRentUnit(d.rentUnit === '星期' || d.rentUnit === '月' || d.rentUnit === '學期' ? d.rentUnit : '月');
        setFDeposit(d.deposit || '');
        setFDistrict(d.district);
        setFPublisher(d.publisher);
        setFYear(d.year);
        setFDesc(d.desc);
        setFPhotos(Array.isArray(d.photos) ? d.photos.filter((u): u is string => typeof u === 'string') : []);
        const s = clampStep(d.step);
        setStep(s);
        setHighestStep(s);
        setDraftSaved(true);
      }
      setEditLoaded(true);
      return;
    }
    setEditId(id);
    (async () => {
      const r = await call('myListings');
      const server = (r.ok ? (r.listings as Listing[]) : []).find((l) => l.id === id);
      const mine = server || loadMyListings().find((l) => l.id === id);
      if (mine) {
        setFTitle(mine.title);
        setFCategory(mine.category);
        setFSubject(mine.subject);
        setFGrade(mine.grade);
        setFCondition(mine.condition);
        setFPrice(String(mine.price));
        setFKind(mine.kind || '出售');
        setFRentPrice(mine.rentPrice ? String(mine.rentPrice) : '');
        setFRentN(mine.rentPeriod ? String(mine.rentPeriod.n) : '1');
        setFRentUnit(mine.rentPeriod?.unit || '月');
        setFDeposit(mine.deposit != null ? String(mine.deposit) : '');
        setFDistrict(mine.district);
        setFPublisher(mine.publisher === '—' ? '' : mine.publisher);
        setFYear(mine.year === '—' ? '' : mine.year);
        setFDesc(mine.desc);
        setFPhotos(mine.photos || []);
      } else {
        setError('搵唔到呢件貨，改唔到');
      }
      // 編輯模式值已經填晒，逐段撳「下一步」過，驗證照過
      setHighestStep(3);
      setEditLoaded(true);
    })();
  }, []);

  // 草稿自動儲存：填咗嘢就存，轉頁／refresh 返嚟仲喺度（相片係 Blob URL，存埋）
  useEffect(() => {
    if (!editLoaded || editId) return;
    const draft: Draft = {
      title: fTitle,
      category: fCategory,
      subject: fSubject,
      grade: fGrade,
      condition: fCondition,
      price: fPrice,
      district: fDistrict,
      publisher: fPublisher,
      year: fYear,
      desc: fDesc,
      photos: fPhotos,
      kind: fKind,
      rentPrice: fRentPrice,
      rentN: fRentN,
      rentUnit: fRentUnit,
      deposit: fDeposit,
      step,
    };
    const empty = !fTitle && !fPrice && !fDesc && !fPublisher && !fYear && !fRentPrice && !fDeposit && fPhotos.length === 0;
    try {
      if (empty) window.localStorage.removeItem(DRAFT_KEY);
      else {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        setDraftSaved(true);
      }
    } catch {
      // 存唔到都唔好搞爛成個頁面
    }
  }, [editLoaded, editId, fTitle, fCategory, fSubject, fGrade, fCondition, fPrice, fKind, fRentPrice, fRentN, fRentUnit, fDeposit, fDistrict, fPublisher, fYear, fDesc, fPhotos, step]);

  // 價錢建議＋查重：科目一轉就睇下同科而家有咩貨
  useEffect(() => {
    if (!editLoaded) return;
    call('listListings', { q: '', category: '', subject: fSubject, grade: '', district: '' }).then((r) => {
      if (!r.ok) return;
      const list = r.listings as Listing[];
      const prices = list.map((l) => l.price).sort((a, b) => a - b);
      if (prices.length > 0) {
        const mid = prices[Math.floor(prices.length / 2)];
        setPriceHint(`同科（${fSubject}）而家有 ${prices.length} 件，價錢中位數 HK$${mid}，可以參考下`);
      } else {
        setPriceHint(`同科（${fSubject}）暫時未有其他貨，你係第一個放`);
      }
      const dup = list.find((l) => l.id !== editId && l.subject === fSubject && l.title.trim().toLowerCase() === fTitle.trim().toLowerCase());
      setDupWarning(fTitle.trim() ? dup || null : null);
    });
  }, [editLoaded, fSubject, fTitle, editId]);

  // 上傳 queue：一張一張順住揀嘅次序上傳，等縮圖次序永遠跟揀相次序；成功嗰張先換做 Blob URL 入 fPhotos
  const processQueue = async () => {
    if (queueActiveRef.current) return;
    queueActiveRef.current = true;
    try {
      for (;;) {
        const next = pendingRef.current.find((p) => p.status === 'uploading');
        if (!next) break;
        const res = await uploadSingle(
          next.file,
          (pct) => {
            setPending((prev) => prev.map((p) => (p.id === next.id ? { ...p, progress: pct } : p)));
          },
          (xhr) => {
            pendingXhrRef.current.set(next.id, xhr);
          }
        );
        pendingXhrRef.current.delete(next.id);
        // 途中撳咗 ✕ 取消咗嘅話，呢張已經唔喺 list，直接跳去下一張
        if (!pendingRef.current.some((p) => p.id === next.id)) continue;
        if (res.ok) {
          setPending((prev) => {
            const item = prev.find((p) => p.id === next.id);
            if (item) URL.revokeObjectURL(item.localUrl);
            return prev.filter((p) => p.id !== next.id);
          });
          setFPhotos((prev) => [...prev, res.url]);
          clearFieldError('photos');
        } else if (!res.cancelled) {
          setPending((prev) => prev.map((p) => (p.id === next.id ? { ...p, status: 'failed', error: res.error } : p)));
          setUploadError(res.error);
        }
      }
    } finally {
      queueActiveRef.current = false;
    }
  };

  const retryPending = (id: string) => {
    setUploadError('');
    setPending((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'uploading', progress: 0 } : p)));
    void processQueue();
  };

  const cancelPending = (id: string) => {
    const xhr = pendingXhrRef.current.get(id);
    if (xhr) xhr.abort();
    pendingXhrRef.current.delete(id);
    setPending((prev) => {
      const item = prev.find((p) => p.id === id);
      if (item) URL.revokeObjectURL(item.localUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const addPhotos = (files: File[] | FileList | null) => {
    if (!files || files.length === 0) return;
    const picked = Array.from(files);
    // 10 張上限計埋未上傳完嗰啲
    if (fPhotos.length + pendingPhotos.length + picked.length > MAX_PHOTOS) {
      setUploadError(`最多上傳 ${MAX_PHOTOS} 張相，而家已經有 ${fPhotos.length + pendingPhotos.length} 張`);
      return;
    }
    setUploadError('');
    // 揀咗即刻出本地縮圖，唔等上傳完
    const items: PendingPhoto[] = picked.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      localUrl: URL.createObjectURL(file),
      file,
      progress: 0,
      status: 'uploading',
    }));
    setPending((prev) => [...prev, ...items]);
    void processQueue();
  };

  // 桌面拖放上傳（react-dropzone）：noClick/noKeyboard，唔搶原有影相／揀相掣，淨係處理拖放；
  // 電話冇拖放，行為不變。accept 同 /api/upload 嗰套一致（JPEG／PNG／WebP）。
  const { getRootProps, isDragActive } = useDropzone({
    onDrop: (accepted) => {
      if (accepted.length > 0) addPhotos(accepted);
    },
    onDropRejected: () => setUploadError('淨係接受 JPEG、PNG、WebP 相片'),
    accept: { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'] },
    multiple: true,
    noClick: true,
    noKeyboard: true,
  });

  const movePhoto = (i: number, dir: 1 | -1) => {
    setFPhotos((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  // 拖拽調位：PointerSensor 要郁 8px 先開始拖，碌表單唔會誤觸；鍵盤 sensor 做無障礙後備
  const photoSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const onPhotoDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setFPhotos((prev) => {
      const oldIndex = prev.indexOf(active.id as string);
      const newIndex = prev.indexOf(over.id as string);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const removePhoto = (i: number) => {
    setFPhotos((prev) => prev.filter((_, x) => x !== i));
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!fTitle.trim()) errs.title = '請填書名';
    const price = Number(fPrice);
    if (!fPrice.trim()) errs.price = '請填價錢';
    else if (!Number.isFinite(price) || price <= 0) errs.price = '價錢要係大過 0 嘅數字';
    else if (!Number.isInteger(price)) errs.price = '價錢請填整數';
    if (fKind === '租借') {
      const rent = Number(fRentPrice);
      if (!fRentPrice.trim()) errs.rentPrice = '請填租金';
      else if (!Number.isFinite(rent) || rent <= 0) errs.rentPrice = '租金要係大過 0 嘅數字';
      else if (!Number.isInteger(rent)) errs.rentPrice = '租金請填整數';
      const dep = Number(fDeposit);
      if (!fDeposit.trim()) errs.deposit = '請填按金，可以填 0';
      else if (!Number.isFinite(dep) || dep < 0) errs.deposit = '按金唔可以係負數';
      else if (!Number.isInteger(dep)) errs.deposit = '按金請填整數';
      const n = Number(fRentN);
      if (!fRentN.trim() || !Number.isInteger(n) || n < 1) errs.rentN = '租期至少係 1';
    }
    if (fPhotos.length === 0) errs.photos = '請至少上傳一張相，買家要睇到件貨係咩樣先會問';
    lastErrorsRef.current = errs;
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /** 每步只 check 嗰步：規則同文案同 validate() 一模一樣，只係時機由提交搬去過步 */
  const validateStep = (n: number): boolean => {
    const errs: Record<string, string> = {};
    if (n === 0) {
      if (fPhotos.length === 0) errs.photos = '請至少上傳一張相，買家要睇到件貨係咩樣先會問';
    } else if (n === 1) {
      if (!fTitle.trim()) errs.title = '請填書名';
      if (!fCategory) errs.category = '請揀類別';
      if (!fSubject) errs.subject = '請揀科目';
      if (!fGrade) errs.grade = '請揀年級';
      if (!fCondition) errs.condition = '請揀新舊程度';
    } else if (n === 2) {
      const price = Number(fPrice);
      if (!fPrice.trim()) errs.price = '請填價錢';
      else if (!Number.isFinite(price) || price <= 0) errs.price = '價錢要係大過 0 嘅數字';
      else if (!Number.isInteger(price)) errs.price = '價錢請填整數';
      if (fKind === '租借') {
        const rent = Number(fRentPrice);
        if (!fRentPrice.trim()) errs.rentPrice = '請填租金';
        else if (!Number.isFinite(rent) || rent <= 0) errs.rentPrice = '租金要係大過 0 嘅數字';
        else if (!Number.isInteger(rent)) errs.rentPrice = '租金請填整數';
        const dep = Number(fDeposit);
        if (!fDeposit.trim()) errs.deposit = '請填按金，可以填 0';
        else if (!Number.isFinite(dep) || dep < 0) errs.deposit = '按金唔可以係負數';
        else if (!Number.isInteger(dep)) errs.deposit = '按金請填整數';
        const m = Number(fRentN);
        if (!fRentN.trim() || !Number.isInteger(m) || m < 1) errs.rentN = '租期至少係 1';
      }
    } else if (n === 3) {
      if (!fDistrict) errs.district = '請揀地區';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const lockNav = () => {
    navLockRef.current = true;
    if (navLockTimer.current) clearTimeout(navLockTimer.current);
    navLockTimer.current = setTimeout(() => {
      navLockRef.current = false;
    }, NAV_LOCK_MS);
  };

  const goNext = () => {
    if (navLockRef.current || submitting || uploading || step >= 3) return;
    if (!validateStep(step)) return;
    lockNav();
    setDirection(1);
    setStep((s) => Math.min(s + 1, 3));
    setHighestStep((h) => Math.max(h, step + 1));
  };

  const goBack = () => {
    if (navLockRef.current || step <= 0) return;
    lockNav();
    setDirection(-1);
    setStep((s) => Math.max(s - 1, 0));
    setError('');
  };

  const goToStep = (n: number) => {
    if (navLockRef.current) return;
    if (n < 0 || n > 3 || n > highestStep || n === step) return;
    lockNav();
    setDirection(n > step ? 1 : -1);
    setStep(n);
    setError('');
  };

  const submitSell = async () => {
    setError('');
    if (!validate()) {
      if (Object.keys(lastErrorsRef.current).some((k) => k !== 'district')) {
        setError('有資料未填好，請撳「上一步」返去改返');
      }
      return;
    }
    if (!validateStep(3)) return;
    setSubmitting(true);
    const payload = {
      title: fTitle,
      category: fCategory,
      subject: fSubject,
      grade: fGrade,
      condition: fCondition,
      price: fPrice,
      kind: fKind,
      ...(fKind === '租借'
        ? { rentPrice: fRentPrice, rentPeriod: { n: Number(fRentN), unit: fRentUnit }, deposit: fDeposit }
        : {}),
      district: fDistrict,
      publisher: fPublisher,
      year: fYear,
      desc: fDesc,
      photos: fPhotos,
    };
    if (editId) {
      const r = await call('updateListing', { id: editId, ...payload });
      setSubmitting(false);
      if (!r.ok) {
        setError(r.error || '改唔到');
        return;
      }
      updateMyListing(editId, {
        ...payload,
        price: Number(fPrice),
        ...(fKind === '租借'
          ? { rentPrice: Number(fRentPrice), rentPeriod: { n: Number(fRentN), unit: fRentUnit }, deposit: Number(fDeposit) }
          : { rentPrice: undefined, rentPeriod: undefined, deposit: undefined }),
      });
      router.push(`/listing/${editId}?fresh=1`);
      return;
    }
    const r = await call('createListing', payload);
    setSubmitting(false);
    if (!r.ok) {
      setError(r.error || '放唔到貨');
      return;
    }
    // 成功放上架：清走草稿；自己放嘅貨存喺呢部機嘅 localStorage，reload 之後仲喺度
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // 唔理
    }
    saveMyListing(r.listing);
    router.push(`/listing/${r.listing.id}?fresh=1`);
  };

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // 唔理
    }
    pendingXhrRef.current.forEach((xhr) => xhr.abort());
    pendingXhrRef.current.clear();
    pendingRef.current.forEach((p) => URL.revokeObjectURL(p.localUrl));
    setPending([]);
    setFTitle('');
    setFPrice('');
    setFKind('出售');
    setFRentPrice('');
    setFRentN('1');
    setFRentUnit('月');
    setFDeposit('');
    setFDesc('');
    setFPublisher('');
    setFYear('');
    setFPhotos([]);
    setStep(0);
    setHighestStep(0);
    setDraftSaved(false);
  };

  // 建議租金：書價 × 租期比率（星期 5%、月 15%、學期 30%），賣家可以照跟或者自己改
  const rentSuggestion =
    fKind === '租借' && Number(fPrice) > 0
      ? suggestedRent(Number(fPrice), { n: Number(fRentN) > 0 ? Number(fRentN) : 1, unit: fRentUnit })
      : null;

  // 即時預覽：未放上架都睇到張卡出嚟係咩樣
  const preview: Listing = {
    id: 'preview',
    title: fTitle.trim() || '書名未填',
    category: fCategory,
    subject: fSubject,
    grade: fGrade,
    publisher: fPublisher.trim() || '—',
    year: fYear.trim() || '—',
    condition: fCondition,
    price: Number(fPrice) > 0 ? Number(fPrice) : 0,
    kind: fKind,
    ...(fKind === '租借'
      ? {
          rentPrice: Number(fRentPrice) > 0 ? Number(fRentPrice) : rentSuggestion || 0,
          rentPeriod: { n: Number(fRentN) > 0 ? Number(fRentN) : 1, unit: fRentUnit },
          deposit: Number(fDeposit) >= 0 ? Number(fDeposit) : 0,
        }
      : {}),
    district: fDistrict,
    seller: '我',
    status: '有貨',
    desc: fDesc,
    photos: fPhotos,
    color: '#A64B32',
    mine: true,
    createdAt: Date.now(),
    views: 0,
  };

  // 第 4 步檢查一次：撳任何一行返去嗰步改
  const reviewRows: { label: string; value: string; step: number }[] = [
    { label: '書名', value: fTitle.trim() || '—', step: 1 },
    { label: '類別', value: fCategory, step: 1 },
    { label: '科目', value: fSubject, step: 1 },
    { label: '年級', value: fGrade, step: 1 },
    { label: '新舊程度', value: fCondition, step: 1 },
    { label: '出售定租借', value: fKind, step: 2 },
    { label: '價錢', value: fPrice.trim() ? `HK$${fPrice}` : '—', step: 2 },
    ...(fKind === '租借'
      ? [
          { label: '租期', value: `${fRentN} ${fRentUnit === '星期' ? '星期' : fRentUnit === '月' ? '個月' : '個學期'}`, step: 2 },
          { label: '租金', value: fRentPrice.trim() ? `HK$${fRentPrice}／${rentPeriodLabel({ n: Number(fRentN) > 0 ? Number(fRentN) : 1, unit: fRentUnit })}` : '—', step: 2 },
          { label: '按金', value: fDeposit.trim() ? `HK$${fDeposit}` : '—', step: 2 },
        ]
      : []),
    { label: '地區', value: fDistrict || '—', step: 3 },
    { label: '出版社', value: fPublisher.trim() || '—', step: 3 },
    { label: '年份', value: fYear.trim() || '—', step: 3 },
    { label: '簡介', value: fDesc.trim() || '—', step: 3 },
  ];

  return (
    <>
      <div className="sell-header">
        <button type="button" className="sell-close" aria-label="離開放貨" onClick={() => router.push('/')}>
          <CloseIcon size={20} />
        </button>
        <h1>{editId ? '改貨' : '放貨'}</h1>
      </div>
      {draftSaved && !editId && (
        <p className="small" role="status">
          草稿已自動儲存，轉頁或者 refresh 返嚟都唔會唔見。 <button type="button" className="clear-filters" onClick={clearDraft}>清走草稿</button>
        </p>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <StepProgress step={step} />
      <div className="form sell-form">
        <MotionConfig reducedMotion="user">
          <div className="step-viewport">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                className="step-panel"
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: direction * STEP_SLIDE_PX }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -direction * STEP_SLIDE_PX }}
                transition={reduceMotion ? { duration: 0 } : { duration: STEP_SLIDE_S, ease: MOTION_EASE }}
              >
        {step === 0 && (
          <>
            <StepField index={0}>
              <label>
                相片 <span className="req">（必填，至少一張，最多 {MAX_PHOTOS} 張）</span>
              </label>
              <div className={`photo-drop${isDragActive ? ' drag-active' : ''}`} {...getRootProps({ role: 'group', 'aria-label': '拖放相片到呢度上傳' })}>
                <div className="photo-pick">
                  <label className="btn btn-primary photo-btn">
                    <CameraIcon size={18} /> 影相
                    <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                  </label>
                  <label className="btn btn-ghost photo-btn">
                    <ImageIcon size={18} /> 由相簿揀相
                    <input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                  </label>
                </div>
                <div className="hint">{isDragActive ? '放開以上傳相片' : '相會公開俾買家睇，唔好影到電話、地址或者其他私隱。拖住相片可以調位，第一張係封面。'}</div>
                {uploadError && (
                  <div className="field-error" role="alert">
                    {uploadError}
                  </div>
                )}
                {fieldErrors.photos && <div className="field-error">{fieldErrors.photos}</div>}
                {(fPhotos.length > 0 || pendingPhotos.length > 0) && (
                  <div className="photo-thumbs">
                    {fPhotos.length > 0 && (
                      <DndContext sensors={photoSensors} collisionDetection={closestCenter} onDragEnd={onPhotoDragEnd}>
                        <SortableContext items={fPhotos} strategy={rectSortingStrategy}>
                          {fPhotos.map((src, i) => (
                            <SortablePhotoThumb key={src} src={src} index={i} total={fPhotos.length} onMove={movePhoto} onRemove={removePhoto} />
                          ))}
                        </SortableContext>
                      </DndContext>
                    )}
                    {pendingPhotos.map((p, j) => (
                      <PendingPhotoThumb
                        key={p.id}
                        item={p}
                        index={fPhotos.length + j}
                        onRetry={() => retryPending(p.id)}
                        onCancel={() => cancelPending(p.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </StepField>

            <StepField index={1}>
              <label>
                即時預覽 <span className="req">（未放上架）</span>
              </label>
              <ListingCard listing={preview} showFav={false} />
            </StepField>
          </>
        )}

        {step === 1 && (
          <>
            <StepField index={0}>
              <label htmlFor="f-title">
                書名 <span className="req">（必填）</span>
              </label>
              <input
                id="f-title"
                type="text"
                placeholder="例如：新編中國語文（中三）"
                value={fTitle}
                className={fieldErrors.title ? 'invalid' : ''}
                onChange={(e) => {
                  setFTitle(e.target.value);
                  clearFieldError('title');
                }}
              />
              {fieldErrors.title && <div className="field-error">{fieldErrors.title}</div>}
              {dupWarning && (
                <div className="dup-warn">
                  已經有人放緊同一本書（{dupWarning.subject}，HK${dupWarning.price}）：{' '}
                  <Link href={`/listing/${dupWarning.id}`}>{dupWarning.title}</Link>。你可以照放，或者去睇下人哋賣幾錢。
                </div>
              )}
            </StepField>
            <StepField index={1}>
              <label>
                類別 <span className="req">（必填）</span>
              </label>
              <div className="chips">
                {(meta?.categories || []).map((c) => (
                  <button key={c} type="button" className={`chip${fCategory === c ? ' active' : ''}`} onClick={() => setFCategory(c as Category)}>
                    {c}
                  </button>
                ))}
              </div>
              {fieldErrors.category && <div className="field-error">{fieldErrors.category}</div>}
            </StepField>
            <StepField index={2}>
              <label htmlFor="f-subject">
                科目 <span className="req">（必填）</span>
              </label>
              <select
                id="f-subject"
                value={fSubject}
                className={fieldErrors.subject ? 'invalid' : ''}
                onChange={(e) => {
                  setFSubject(e.target.value);
                  clearFieldError('subject');
                }}
              >
                {(meta?.subjects || []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {fieldErrors.subject && <div className="field-error">{fieldErrors.subject}</div>}
            </StepField>
            <StepField index={3}>
              <label htmlFor="f-grade">
                年級 <span className="req">（必填）</span>
              </label>
              <select
                id="f-grade"
                value={fGrade}
                className={fieldErrors.grade ? 'invalid' : ''}
                onChange={(e) => {
                  setFGrade(e.target.value);
                  clearFieldError('grade');
                }}
              >
                {(meta?.grades || []).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              {fieldErrors.grade && <div className="field-error">{fieldErrors.grade}</div>}
            </StepField>
            <StepField index={4}>
              <label htmlFor="f-condition">
                新舊程度 <span className="req">（必填）</span>
              </label>
              <select
                id="f-condition"
                value={fCondition}
                className={fieldErrors.condition ? 'invalid' : ''}
                onChange={(e) => {
                  setFCondition(e.target.value as Condition);
                  clearFieldError('condition');
                }}
              >
                {(meta?.conditions || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {fieldErrors.condition && <div className="field-error">{fieldErrors.condition}</div>}
            </StepField>
          </>
        )}

        {step === 2 && (
          <>
            <StepField index={0}>
              <label>
                出售定租借 <span className="req">（必填）</span>
              </label>
              <div className="chips">
                <button type="button" className={`chip${fKind === '出售' ? ' active' : ''}`} onClick={() => setFKind('出售')}>
                  出售
                </button>
                <button type="button" className={`chip${fKind === '租借' ? ' active' : ''}`} onClick={() => setFKind('租借')}>
                  租借
                </button>
              </div>
            </StepField>
            <StepField index={1}>
              <label htmlFor="f-price">
                {fKind === '租借' ? '書價（HK$）' : '價錢（HK$）'} <span className="req">（必填）</span>
              </label>
              <input
                id="f-price"
                type="number"
                min="1"
                placeholder="例如：60"
                value={fPrice}
                className={fieldErrors.price ? 'invalid' : ''}
                onChange={(e) => {
                  setFPrice(e.target.value);
                  clearFieldError('price');
                }}
              />
              {fieldErrors.price && <div className="field-error">{fieldErrors.price}</div>}
              {priceHint && <div className="price-hint">{priceHint}</div>}
              <div className="hint">面交畀現金，App 入面唔會收錢。</div>
            </StepField>
            {fKind === '租借' && (
              <>
                <StepField index={2}>
                  <label htmlFor="f-rent-n">
                    租期 <span className="req">（必填）</span>
                  </label>
                  <div className="rent-period-row">
                    <input
                      id="f-rent-n"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      value={fRentN}
                      className={fieldErrors.rentN ? 'invalid' : ''}
                      onChange={(e) => {
                        setFRentN(e.target.value);
                        clearFieldError('rentN');
                      }}
                    />
                    <select aria-label="租期單位" value={fRentUnit} onChange={(e) => setFRentUnit(e.target.value as RentUnit)}>
                      <option value="星期">星期</option>
                      <option value="月">個月</option>
                      <option value="學期">個學期</option>
                    </select>
                  </div>
                  {fieldErrors.rentN && <div className="field-error">{fieldErrors.rentN}</div>}
                </StepField>
                <StepField index={3}>
                  <label htmlFor="f-rent-price">
                    租金（HK$／{rentPeriodLabel({ n: Number(fRentN) > 0 ? Number(fRentN) : 1, unit: fRentUnit })}) <span className="req">（必填）</span>
                  </label>
                  <input
                    id="f-rent-price"
                    type="number"
                    min="1"
                    placeholder="例如：15"
                    value={fRentPrice}
                    className={fieldErrors.rentPrice ? 'invalid' : ''}
                    onChange={(e) => {
                      setFRentPrice(e.target.value);
                      clearFieldError('rentPrice');
                    }}
                  />
                  {fieldErrors.rentPrice && <div className="field-error">{fieldErrors.rentPrice}</div>}
                  {rentSuggestion !== null && (
                    <div className="price-hint">
                      建議租金 HK${rentSuggestion}（書價 HK${Number(fPrice)}，{rentPeriodLabel({ n: Number(fRentN) > 0 ? Number(fRentN) : 1, unit: fRentUnit })}）{' '}
                      <button type="button" className="clear-filters" onClick={() => setFRentPrice(String(rentSuggestion))}>
                        用建議價
                      </button>
                    </div>
                  )}
                </StepField>
                <StepField index={4}>
                  <label htmlFor="f-deposit">
                    按金（HK$） <span className="req">（必填，可以填 0）</span>
                  </label>
                  <input
                    id="f-deposit"
                    type="number"
                    min="0"
                    placeholder="例如：50"
                    value={fDeposit}
                    className={fieldErrors.deposit ? 'invalid' : ''}
                    onChange={(e) => {
                      setFDeposit(e.target.value);
                      clearFieldError('deposit');
                    }}
                  />
                  {fieldErrors.deposit && <div className="field-error">{fieldErrors.deposit}</div>}
                  <div className="hint">書爛咗或者唔見咗，喺按金入面扣，扣幾多你話事；逾期唔還，扣晒成筆按金。</div>
                </StepField>
              </>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <StepField index={0}>
              <label htmlFor="f-district">
                地區 <span className="req">（必填）</span>
              </label>
              <select
                id="f-district"
                value={fDistrict}
                className={fieldErrors.district ? 'invalid' : ''}
                onChange={(e) => {
                  setFDistrict(e.target.value);
                  clearFieldError('district');
                }}
              >
                {(meta?.districts || []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {fieldErrors.district && <div className="field-error">{fieldErrors.district}</div>}
              <div className="hint">淨係顯示地區，唔好填詳細地址。</div>
            </StepField>
            <StepField index={1}>
              <Accordion.Root
                type="single"
                collapsible
                value={showOptionals ? 'optionals' : ''}
                onValueChange={(v) => setShowOptionals(v === 'optionals')}
              >
                <Accordion.Item value="optionals" className="optionals-item">
                  <Accordion.Header>
                    <Accordion.Trigger className="optionals-toggle">
                      <span>選填資料</span>
                      <span aria-hidden="true">{showOptionals ? '▴' : '▾'}</span>
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="optionals-body">
                    <StepField index={2}>
                      <label htmlFor="f-publisher">出版社（選填）</label>
                      <input id="f-publisher" type="text" placeholder="例如：啟思" value={fPublisher} onChange={(e) => setFPublisher(e.target.value)} />
                    </StepField>
                    <StepField index={3}>
                      <label htmlFor="f-year">年份（選填）</label>
                      <input id="f-year" type="text" placeholder="例如：2024" value={fYear} onChange={(e) => setFYear(e.target.value)} />
                    </StepField>
                    <StepField index={4}>
                      <label htmlFor="f-desc">簡介（選填）</label>
                      <textarea id="f-desc" placeholder="講下書況，例如有冇筆記、爛唔爛" value={fDesc} onChange={(e) => setFDesc(e.target.value)} />
                    </StepField>
                  </Accordion.Content>
                </Accordion.Item>
              </Accordion.Root>
            </StepField>
            <StepField index={5}>
              <label>檢查一次</label>
              <ListingCard listing={preview} showFav={false} />
              <div className="review-rows">
                {reviewRows.map((row) => (
                  <button key={row.label} type="button" className="review-row" onClick={() => goToStep(row.step)}>
                    <span className="review-label">{row.label}</span>
                    <span className="review-value">{row.value}</span>
                  </button>
                ))}
              </div>
            </StepField>
          </>
        )}
              </motion.div>
            </AnimatePresence>
          </div>
        </MotionConfig>

        <div className="step-nav">
          {step === 3 ? (
            <button type="button" className="btn btn-primary btn-block sell-submit" onClick={submitSell} disabled={submitting || uploading}>
              {submitting ? '放緊…' : editId ? '儲存修改' : '放上架'}
            </button>
          ) : (
            <>
              {step > 0 ? (
                <motion.button
                  type="button"
                  className="step-back-text"
                  onClick={goBack}
                  whileTap={reduceMotion ? undefined : { scale: BTN_TAP_SCALE }}
                  transition={BTN_TAP_SPRING}
                >
                  返回
                </motion.button>
              ) : (
                <span className="step-nav-spacer" aria-hidden="true" />
              )}
              <motion.button
                type="button"
                className="btn btn-primary step-next"
                onClick={goNext}
                disabled={uploading}
                whileTap={reduceMotion ? undefined : { scale: BTN_TAP_SCALE }}
                transition={BTN_TAP_SPRING}
              >
                下一步
              </motion.button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
