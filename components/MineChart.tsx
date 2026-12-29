'use client';
import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { Listing } from '@/lib/store';
import { CATEGORIES } from '@/lib/store';

// ECharts 用 tree-shaken 引入（淨係柱狀圖 + 座標軸 + 提示，唔成個庫入晒）
echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

/** 我放嘅貨・按類別：數係真數，嚟自 myListings；得 0 件嗰類唔畫出嚟。冇貨嗰陣由 Mine page 唔 render 呢個 component。 */
export default function MineChart({ listings }: { listings: Listing[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const counts = CATEGORIES.map((c) => ({
    name: c,
    value: listings.filter((l) => l.category === c).length,
  })).filter((d) => d.value > 0);

  useEffect(() => {
    if (!ref.current || counts.length === 0) return;
    const chart = echarts.init(ref.current);
    const applyOption = () => {
      const cs = getComputedStyle(document.documentElement);
      const v = (name: string) => cs.getPropertyValue(name).trim();
      chart.setOption({
        animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        textStyle: { fontFamily: v('--font') || 'sans-serif' },
        grid: { left: 0, right: 0, top: 24, bottom: 0, containLabel: true },
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: '{b}：{c} 件',
        },
        xAxis: {
          type: 'category',
          data: counts.map((d) => d.name),
          axisLabel: { color: v('--muted'), fontSize: 12, interval: 0 },
          axisLine: { lineStyle: { color: v('--line') } },
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          minInterval: 1,
          axisLabel: { color: v('--muted'), fontSize: 12 },
          splitLine: { lineStyle: { color: v('--line') } },
        },
        series: [
          {
            type: 'bar',
            data: counts.map((d) => d.value),
            itemStyle: { color: v('--accent'), borderRadius: [4, 4, 0, 0] },
            barWidth: '40%',
            label: { show: true, position: 'top', color: v('--ink'), fontSize: 12, formatter: '{c} 件' },
          },
        ],
      });
    };
    applyOption();
    // 轉深色／淺色嗰陣，顏色要跟住變（MutationObserver 睇 html data-theme）
    const mo = new MutationObserver(applyOption);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      mo.disconnect();
      window.removeEventListener('resize', onResize);
      chart.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings]);

  return <div ref={ref} className="mine-chart" role="img" aria-label={`我放嘅貨按類別：${counts.map((d) => `${d.name} ${d.value} 件`).join('、')}`} />;
}
