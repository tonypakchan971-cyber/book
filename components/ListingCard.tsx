'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Listing } from '@/lib/store';
import { avatarLetter, rentPeriodLabel } from '@/lib/store';
import { isFavourite, toggleFavourite } from '@/lib/favourites';
import { motion } from 'motion/react';
import { FAV_POP_SPRING, FAV_BURST_COUNT, FAV_BURST_PX, FAV_BURST_S } from '@/lib/motion';
import { photoSrcSet } from '@/lib/photo';
import Cover from './Cover';
import BreathDot from './BreathDot';
import { HeartIcon } from './icons';

export function Avatar({ name, size = 'sm' }: { name: string; size?: 'sm' | 'md' }) {
  return (
    <span className={`avatar avatar-${size}`} aria-hidden="true">
      {avatarLetter(name)}
    </span>
  );
}

export function FavButton({ listing, label = false }: { listing: Listing; label?: boolean }) {
  const [fav, setFav] = useState(false);
  // 收藏爆開（bencho.dev Like）：淨係加收藏嗰陣出粒子＋「+1」，取消收藏唔出
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    setFav(isFavourite(listing.id));
    const sync = () => setFav(isFavourite(listing.id));
    window.addEventListener('favourites-changed', sync);
    return () => window.removeEventListener('favourites-changed', sync);
  }, [listing.id]);
  const onFavClick = () => {
    const nowFav = toggleFavourite(listing.id);
    setFav(nowFav);
    if (nowFav) setBurst((b) => b + 1);
  };
  return (
    <motion.button
      type="button"
      className={`fav-btn${fav ? ' fav' : ''}`}
      aria-label={fav ? `取消收藏 ${listing.title}` : `收藏 ${listing.title}`}
      aria-pressed={fav}
      onClick={onFavClick}
      whileTap={{ scale: 0.88 }}
    >
      <motion.span
        key={String(fav)}
        style={{ display: 'inline-flex' }}
        initial={{ scale: 0.5 }}
        animate={fav ? { scale: [0.5, 1.4, 1] } : { scale: 1 }}
        transition={fav ? { duration: 0.45, times: [0, 0.45, 1], ease: 'easeOut' } : FAV_POP_SPRING}
      >
        <HeartIcon size={18} filled={fav} />
      </motion.span>
      {burst > 0 && fav && (
        <span className="fav-burst" aria-hidden="true" key={burst}>
          {Array.from({ length: FAV_BURST_COUNT }).map((_, i) => {
            const angle = (i / FAV_BURST_COUNT) * Math.PI * 2;
            const dist = FAV_BURST_PX * (0.7 + (i % 3) * 0.25);
            return (
              <motion.span
                key={i}
                className="fav-particle"
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, opacity: 0, scale: 0.3 }}
                transition={{ duration: FAV_BURST_S, ease: 'easeOut' }}
                onAnimationComplete={() => {
                  if (i === 0) setBurst(0);
                }}
              />
            );
          })}
          <motion.span
            className="fav-plus"
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], y: -26 }}
            transition={{ duration: 0.6, times: [0, 0.3, 1], ease: 'easeOut' }}
          >
            +1
          </motion.span>
        </span>
      )}
      {label && (fav ? '已收藏' : '收藏')}
    </motion.button>
  );
}

/** 畫廊卡：相行先、書名一行、價錢最搶眼；高矮由 ratio 輪換（首頁 masonry 用） */
export default function ListingCard({ listing, showFav = true, ratio = 'wide' }: { listing: Listing; showFav?: boolean; ratio?: 'tall' | 'wide' | 'square' }) {
  const photo = (listing.photos || [])[0];
  // 相片載入：未載好嗰陣相位中央一粒呼吸光點；載好／載唔到都收起
  const [imgLoaded, setImgLoaded] = useState(false);
  const isRental = (listing.kind || '出售') === '租借';
  const isOut = listing.status === '已售出' || listing.status === '借出咗';
  const rentLabel = isRental && listing.rentPrice && listing.rentPeriod ? `HK$${listing.rentPrice}／${rentPeriodLabel(listing.rentPeriod)}` : null;
  const photoClass = `card-photo${ratio === 'tall' ? ' ar-tall' : ratio === 'square' ? ' ar-square' : ''}`;
  return (
    <div className="card-wrap" data-listing-id={listing.id}>
      <Link href={`/listing/${listing.id}`} className={`card${isOut ? ' sold' : ''}`}>
        {photo ? (
          <span className={photoClass}>
            <img src={photo} srcSet={photoSrcSet(photo)} sizes="(max-width: 720px) 50vw, 33vw" alt={listing.title} loading="lazy" draggable={false} onLoad={() => setImgLoaded(true)} onError={() => setImgLoaded(true)} />
            {!imgLoaded && (
              <span className="photo-breath" aria-hidden="true">
                <BreathDot />
              </span>
            )}
            <span className="card-cat">{listing.category}</span>
          </span>
        ) : (
          <Cover listing={listing} />
        )}
        <span className="card-body">
          <h3>{listing.title}</h3>
          <span className="card-foot">
            <span className="price">{rentLabel || `HK$${listing.price}`}</span>
          </span>
        </span>
      </Link>
      {listing.status === '已售出' && <span className="badge sold card-sold-badge">已售出</span>}
      {listing.status === '借出咗' && <span className="badge sold card-sold-badge">借出咗</span>}
      {isRental && listing.status === '有貨' && <span className="badge rent card-rent-badge">租借</span>}
      {showFav && <FavButton listing={listing} />}
    </div>
  );
}
