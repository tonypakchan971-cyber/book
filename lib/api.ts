import type { Listing, Meetup, Rental } from './store';

export interface ThreadView {
  id: string;
  listingId: string;
  buyer: string;
  seller: string;
  createdAt: number;
  listing: Listing | null;
  messages: { id: string; threadId: string; sender: 'me' | 'other' | 'system'; text: string; createdAt: number }[];
  lastMessage: string;
  meetup: Meetup | null;
  rental: Rental | null;
}

export interface Meta {
  categories: string[];
  subjects: string[];
  grades: string[];
  districts: string[];
  conditions: string[];
  meetupTip: string;
}

export async function call(action: string, params: Record<string, unknown> = {}) {
  const res = await fetch('/api/app', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...params }) });
  return res.json();
}
