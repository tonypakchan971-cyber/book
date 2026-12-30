'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Listing } from '@/lib/store';
import { avatarLetter, rentPeriodLabel } from '@/lib/store';
import { isFavourite, toggleFavourite } from '@/lib/favourites';
import { motion } from 'motion/react';
import { FAV_POP_SPRING } from '@/lib/motion';
import Cover from './Cover';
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
  useEffect(() => {
    setFav(isFavourite(listing.id));
    const sync = () => setFav(isFavourite(listing.id));
    window.addEventListener('favourites-changed', sync);
    return () => window.removeEventListener('favourites-changed', sync);
  }, [listing.id]);
  return (
    <motion.button
      type="button"
      className={`fav-btn${fav ? ' fav' : ''}`}
      aria-label={fav ? `取消收藏 ${listing.title}` : `收藏 ${listing.title}`}
      aria-pressed={fav}
      onClick={() => setFav(toggleFavourite(listing.id))}
      whileTap={{ scale: 0.88 }}
    >
      <motion.span
        key={String(fav)}
        style={{ display: 'inline-flex' }}
        initial={{ scale: 0.5 }}
        animate={{ scale: 1 }}
        transition={FAV_POP_SPRING}
      >
        <HeartIcon size={18} filled={fav} />
      </motion.span>
      {label && (fav ? '已收藏' : '收藏')}
    </motion.button>
  );
}

/** 畫廊卡：相行先、書名一行、價錢最搶眼；高矮由 ratio 輪換（首頁 masonry 用） */
export default function ListingCard({ listing, showFav = true, ratio = 'wide' }: { listing: Listing; showFav?: boolean; ratio?: 'tall' | 'wide' | 'square' }) {
  const photo = (listing.photos || [])[0];
  const isRental = (listing.kind || '出售') === '租借';
  const isOut = listing.status === '已售出' || listing.status === '借出咗';
  const rentLabel = isRental && listing.rentPrice && listing.rentPeriod ? `HK$${listing.rentPrice}／${rentPeriodLabel(listing.rentPeriod)}` : null;
  const photoClass = `card-photo${ratio === 'tall' ? ' ar-tall' : ratio === 'square' ? ' ar-square' : ''}`;
  return (
    <div className="card-wrap">
      <Link href={`/listing/${listing.id}`} className={`card${isOut ? ' sold' : ''}`}>
        {photo ? (
          <span className={photoClass}>
            <img src={photo} alt={listing.title} loading="lazy" />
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
