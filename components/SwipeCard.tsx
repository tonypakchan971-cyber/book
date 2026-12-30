'use client';
import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'motion/react';
import type { Listing } from '@/lib/store';
import { toggleFavourite } from '@/lib/favourites';
import { pushToast } from '@/lib/toast';
import { SWIPE_ACTION_PX, SWIPE_DRAG_PX, SWIPE_SPRING, SWIPE_CONFIRM_PX } from '@/lib/motion';
import { HeartIcon, ShareIcon } from './icons';

// 掃卡片（60fps.design X Post Swipe Gesture Reactions）：向右掃收藏、向左掃分享。
// 自寫 pointer 處理，唔用 Motion drag——要精確控制「10px 先算 drag、橫直分流、拖完唔觸發 click」。
// 直向捲動、無限捲動、撳入詳情全部唔可以整壞：未夠 10px 或者直向行先，就乜都唔做，放手俾瀏覽器捲動。
// 拖到一半卡會滑去隔籬欄張卡下面，pointer 事件會走失，所以一確認係橫掃就 setPointerCapture 捉實隻手指，
// 同時將成張卡升上最頂（z-index），唔好俾隔籬欄冚住。
export default function SwipeCard({ listing, children }: { listing: Listing; children: React.ReactNode }) {
  const x = useMotionValue(0);
  const startRef = useRef({ x: 0, y: 0, pointerId: -1 });
  const stateRef = useRef<'idle' | 'maybe' | 'active' | 'abandoned'>('idle');
  const movedRef = useRef(false);
  const widthRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  const rightScale = useTransform(x, [0, SWIPE_ACTION_PX], [0.5, 1.15]);
  const rightOpacity = useTransform(x, [0, SWIPE_ACTION_PX], [0, 1]);
  const leftScale = useTransform(x, [-SWIPE_ACTION_PX, 0], [1.15, 0.5]);
  const leftOpacity = useTransform(x, [-SWIPE_ACTION_PX, 0], [1, 0]);

  const share = async () => {
    const url = `${window.location.origin}/listing/${listing.id}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast('已經複製連結，可以分享俾朋友');
    } catch {
      pushToast('分享唔到，試下喺詳情頁複製連結');
    }
  };

  const finish = (dir: 1 | -1 | 0) => {
    setDragging(false);
    if (dir === 0) {
      animate(x, 0, SWIPE_SPRING);
      return;
    }
    animate(x, dir * SWIPE_CONFIRM_PX, { duration: 0.15, ease: 'easeOut' }).then(() => {
      if (dir === 1) toggleFavourite(listing.id);
      else void share();
      animate(x, 0, SWIPE_SPRING);
    });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.fav-btn')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    startRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    stateRef.current = 'maybe';
    movedRef.current = false;
    widthRef.current = (e.currentTarget as HTMLElement).offsetWidth;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (stateRef.current !== 'maybe' && stateRef.current !== 'active') return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    if (stateRef.current === 'maybe') {
      if (Math.abs(dx) > SWIPE_DRAG_PX && Math.abs(dx) > Math.abs(dy)) {
        stateRef.current = 'active';
        movedRef.current = true;
        setDragging(true);
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(startRef.current.pointerId);
        } catch {
          // 捉唔到都唔好搞爛成個手勢
        }
      } else if (Math.abs(dy) > SWIPE_DRAG_PX && Math.abs(dy) > Math.abs(dx)) {
        stateRef.current = 'abandoned';
        return;
      } else {
        return;
      }
    }
    const w = widthRef.current || 1;
    const clamped = Math.max(-w * 0.6, Math.min(w * 0.6, dx));
    x.set(clamped);
  };

  const onPointerUp = () => {
    if (stateRef.current === 'active') {
      const v = x.get();
      if (v >= SWIPE_ACTION_PX) finish(1);
      else if (v <= -SWIPE_ACTION_PX) finish(-1);
      else finish(0);
    }
    stateRef.current = 'idle';
    setDragging(false);
  };

  return (
    <div
      className="swipe-card"
      style={dragging ? { zIndex: 10 } : undefined}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(e) => {
        if (movedRef.current) {
          e.preventDefault();
          e.stopPropagation();
          movedRef.current = false;
        }
      }}
    >
      <div className="swipe-actions" aria-hidden="true">
        <motion.span className="swipe-action swipe-action-right" style={{ scale: rightScale, opacity: rightOpacity }}>
          <HeartIcon size={26} filled />
          <b>收藏</b>
        </motion.span>
        <motion.span className="swipe-action swipe-action-left" style={{ scale: leftScale, opacity: leftOpacity }}>
          <ShareIcon size={26} />
          <b>分享</b>
        </motion.span>
      </div>
      <motion.div className="swipe-card-inner" style={{ x }}>
        {children}
      </motion.div>
    </div>
  );
}
