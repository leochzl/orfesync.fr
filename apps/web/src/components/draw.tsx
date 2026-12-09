'use client';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib';

/** Trait SVG « dessiné à la main » qui se trace quand il entre dans l'écran. */
export function Draw({ d, className, color = 'currentColor', width = 1.6, viewBox = '0 0 200 10' }: { d: string; className?: string; color?: string; width?: number; viewBox?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { el.classList.add('is-in'); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <svg ref={ref} viewBox={viewBox} preserveAspectRatio="none" className={cn('draw pointer-events-none overflow-visible', className)} aria-hidden>
      <path d={d} pathLength={1} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
