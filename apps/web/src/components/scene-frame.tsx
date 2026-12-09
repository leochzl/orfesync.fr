'use client';
import { useEffect, useRef } from 'react';
import type { DeskScene } from '@/components/three/desk-scene';
import { cn } from '@/lib';

/**
 * Cadre 3D réutilisable : l'atelier OrfèSync vu depuis une station.
 * `station` peut changer (ex. page Fonctionnalités) : la caméra glisse vers la nouvelle vue.
 */
export function SceneFrame({ station, moment, className, children }: { station: number; /** animation du bloc actif (page Fonctionnalités) ; absente = celle de la station */ moment?: string; className?: string; children?: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<DeskScene | null>(null);
  const first = useRef(station);
  const firstMoment = useRef(moment);

  useEffect(() => {
    let dead = false;
    let io: IntersectionObserver | null = null;
    const size = () => { if (!wrap.current) return; const r = wrap.current.getBoundingClientRect(); api.current?.resize(r.width, r.height); api.current?.setClip({ t: 0, r: 0, b: 0, l: 0 }); };
    const onMove = (e: PointerEvent) => api.current?.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    (async () => {
      await document.fonts?.ready;
      const { createDeskScene } = await import('@/components/three/desk-scene');
      if (dead) return;
      try { api.current = createDeskScene(canvas.current!); } catch { return; }
      api.current.setStation(first.current, true);
      api.current.setMoment(firstMoment.current);
      size();
      io = new IntersectionObserver(([e]) => (e?.isIntersecting ? api.current?.start() : api.current?.stop()));
      io.observe(wrap.current!);
      wrap.current!.classList.add('is-ready');
    })();
    const ro = new ResizeObserver(size);
    ro.observe(wrap.current!);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { dead = true; io?.disconnect(); ro.disconnect(); window.removeEventListener('pointermove', onMove); api.current?.dispose(); api.current = null; };
  }, []);

  useEffect(() => { api.current?.setStation(station); }, [station]);
  useEffect(() => { firstMoment.current = moment; api.current?.setMoment(moment); }, [moment]);

  return (
    <div ref={wrap} className={cn('group/frame relative overflow-hidden bg-garnet-50', className)}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-1000 group-[.is-ready]/frame:opacity-100" />
      <div className="grain pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_oklch(0.36_0.12_20/0.25)]" />
      {children}
    </div>
  );
}
