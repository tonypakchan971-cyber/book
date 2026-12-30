export function photoUrl(src: string, w: number): string {
  if (!src) return src;
  if (src.includes('images.unsplash.com')) return src.replace(/([?&])w=\d+/, `$1w=${w}`);
  if (src.includes('images.pexels.com')) return src.replace(/([?&])w=\d+/, `$1w=${w}`);
  return src;
}

export function photoSrcSet(src: string): string | undefined {
  if (!src) return undefined;
  if (!src.includes('images.unsplash.com') && !src.includes('images.pexels.com')) return undefined;
  return `${photoUrl(src, 400)} 400w, ${photoUrl(src, 800)} 800w`;
}
