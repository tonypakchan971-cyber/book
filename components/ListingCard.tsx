'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Listing } from '@/lib/store';
import { avatarLetter, rentPeriodLabel } from '@/lib/store';
import { isFavourite, toggleFavourite } from '@/lib/favourites';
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
    <button
      type="button"
      className={`fav-btn${fav ? ' fav' : ''}`}
      aria-label={fav ? `取消收藏 ${listing.title}` : `收藏 ${listing.title}`}
      aria-pressed={fav}
      onClick={() => setFav(toggleFavourite(listing.id))}
    >
      <HeartIcon size={18} filled={fav} />
      {label && (fav ? '已收藏' : '收藏')}
    </button>
  );
}

/** 單一卡片款行全站：相行先、書名一次、價錢最搶眼、meta 一行、賣家淨係頭像加名 */
export default function ListingCard({ listing, showFav = true }: { listing: Listing; showFav?: boolean }) {
  const photo = (listing.photos || [])[0];
  const isRental = (listing.kind || '出售') === '租借';
  const isOut = listing.status === '已售出' || listing.status === '借出咗';
  const rentLabel = isRental && listing.rentPrice && listing.rentPeriod ? `HK$${listing.rentPrice}／${rentPeriodLabel(listing.rentPeriod)}` : null;
  return (
    <div className="card-wrap">
      <Link href={`/listing/${listing.id}`} className={`card${isOut ? ' sold' : ''}`}>
        {photo ? (
          <span className="card-photo">
            <img src={photo} alt={listing.title} loading="lazy" />
            <span className="card-cat">{listing.category}</span>
          </span>
        ) : (
          <Cover listing={listing} />
        )}
        <span className="card-body">
          <h3>{listing.title}</h3>
          <span className="card-meta">{listing.subject} · {listing.grade}</span>
          <span className="card-foot">
            <span className="price">{rentLabel || `HK$${listing.price}`}</span>
            <span className="card-seller">
              <Avatar name={listing.seller} />
              <span>{listing.seller}</span>
            </span>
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
