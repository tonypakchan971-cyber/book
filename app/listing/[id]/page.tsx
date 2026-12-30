import type { Metadata } from 'next';
import { getState } from '@/lib/store';
import ListingDetailClient from '@/components/ListingDetailClient';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const st = getState();
  const l = st.listings.find((x) => x.id === id);
  if (!l) {
    return { title: '搵唔到呢件貨 — 二手教科書', description: '呢件貨可能已經下架。' };
  }
  const title = `${l.title} · HK$${l.price} — 二手教科書`;
  const description = `${l.subject} · ${l.grade} · ${l.condition} · ${l.district}面交，面交畀現金。${l.desc}`;
  const images = l.photos && l.photos.length > 0 ? [{ url: l.photos[0] }] : undefined;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website', siteName: '二手教科書', images },
    twitter: { card: 'summary_large_image', title, description, images: l.photos && l.photos.length > 0 ? [l.photos[0]] : undefined },
  };
}

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const st = getState();
  const listing = st.listings.find((x) => x.id === id) || null;
  return (
    <>
      {listing?.photos?.[0] ? <link rel="preload" as="image" href={listing.photos[0]} /> : null}
      <ListingDetailClient id={id} initial={listing} />
    </>
  );
}
