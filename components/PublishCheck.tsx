'use client';
import { useEffect, useRef, useState } from 'react';
import { animate, createDrawable, stagger } from 'animejs';
import { PUBLISH_CHECK_DRAW_S, PUBLISH_CHECK_STAGGER_S } from '@/lib/motion';

/**
 * 放上架成功嗰陣畫個剔（anime.js）：圓圈先畫，之後畫剔。
 * 呢個係 Motion 做唔到嘅嘢——Motion 只識補間 CSS/transform，唔識沿住 SVG 路徑逐筆畫。
 * 頭一幀用 opacity 收埋，effect 先 set draw 再現身，唔會閃一下全畫好；
 * draw 屬性唔寫喺 JSX（React 唔認呢個屬性），由 effect / anime 直接 set，之後再 render 都唔會 reset。
 */
export default function PublishCheck() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const shapes = svg.querySelectorAll('.publish-check-draw');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shapes.forEach((el) => el.setAttribute('draw', '0 1'));
      setReady(true);
      return;
    }
    const drawables = createDrawable(shapes, 0, 0);
    animate(drawables, {
      draw: '0 1',
      duration: PUBLISH_CHECK_DRAW_S * 1000,
      delay: stagger(PUBLISH_CHECK_STAGGER_S * 1000),
      ease: 'outQuad',
    });
    setReady(true);
  }, []);
  return (
    <svg ref={svgRef} className="publish-check" width="28" height="28" viewBox="0 0 48 48" aria-hidden="true" style={{ opacity: ready ? 1 : 0 }}>
      <circle className="publish-check-draw" cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth="3" />
      <path className="publish-check-draw" d="M15 24.5 L21.5 31 L33 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
