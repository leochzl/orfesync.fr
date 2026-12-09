'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from '@/components/icons';
import { Note } from '@/components/ui';
import { SceneFrame } from '@/components/scene-frame';
import { cn } from '@/lib';

export interface Block {
  id: string; eyebrow: string; title: string; text: string; points: string[]; station: number;
  /** Animation propre au bloc (desk-scene.ts `Moment`), sinon celle de la station. */
  moment?: string;
  /** Page détaillée. */
  href?: string; more?: string;
}

/**
 * Blocs à gauche, atelier 3D collant à droite : la caméra se pose sur l'objet du bloc actif.
 * Sous 1024 px (téléphone, iPad portrait) : pas de 3D, donc des blocs compacts, tous lisibles (pas de titres estompés).
 */
export function FeaturesScroller({ blocks }: { blocks: Block[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i)); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="wrap cols">
      <div className="col-span-full lg:col-span-5">
        {blocks.map((b, i) => (
          <article key={b.id} id={b.id} data-i={i} ref={(el) => { refs.current[i] = el; }} className="flex scroll-mt-[128px] flex-col justify-center border-garnet-400/40 py-12 max-lg:border-t max-lg:first:border-t-0 lg:min-h-[78vh] lg:py-14">
            <Note num={i + 1} rotate={-2}>{b.eyebrow}</Note>
            <h2 className={cn('display mt-5 text-[38px] transition-colors duration-500 sm:text-[54px]', active === i ? 'text-ink' : 'text-ink lg:text-ink/35')}>{b.title}</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-ink/70">{b.text}</p>
            <ul className="mt-6 border-t border-dashed border-garnet-400/60">
              {b.points.map((p) => <li key={p} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-3 text-[15px]"><Check className="mt-0.5 size-4 shrink-0 text-garnet-600" strokeWidth={1.75} />{p}</li>)}
            </ul>
            {b.href && (
              <Link href={b.href} className="group mt-6 inline-flex items-center gap-3 self-start border border-ink/15 bg-white py-1 pr-4 pl-1 font-mono text-[13px] text-ink transition-colors hover:border-garnet-600 hover:text-garnet-600">
                <span className="grid size-8 place-items-center bg-garnet-600 text-white "><ArrowRight className="size-4 transition-transform duration-500 group-hover:translate-x-0.5" strokeWidth={1.5} /></span>
                {b.more ?? 'Tout savoir'}
              </Link>
            )}
          </article>
        ))}
      </div>
      <div className="max-lg:hidden lg:col-span-6 lg:col-start-7">
        <div className="sticky top-[148px] h-[calc(100svh-172px)]">
          <SceneFrame station={blocks[active]?.station ?? 0} moment={blocks[active]?.moment} className="h-full">
            <div className="absolute bottom-5 left-5 bg-white/90 px-3 py-1.5 font-mono text-[12px] text-garnet-800">{String(active + 1).padStart(2, '0')} / {String(blocks.length).padStart(2, '0')} · {blocks[active]?.eyebrow}</div>
          </SceneFrame>
        </div>
      </div>
    </div>
  );
}
