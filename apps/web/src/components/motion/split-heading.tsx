'use client';
import { useRef } from 'react';
import { gsap, MOTION, SplitText, useGSAP } from './gsap';

type Tag = 'h1' | 'h2' | 'h3' | 'p';

/** Titre révélé ligne par ligne (SplitText + masque), au scroll ou au chargement. */
export function SplitHeading({ as: T = 'h2', className, children, delay = 0, onLoad = false }: { as?: Tag; className?: string; children: React.ReactNode; delay?: number; onLoad?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      const el = ref.current!;
      const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'sl' });
      gsap.from(split.lines, {
        yPercent: 210,
        rotate: 2,
        duration: 1.2,
        ease: 'power4.out',
        stagger: 0.09,
        delay,
        scrollTrigger: onLoad ? undefined : { trigger: el, start: 'top 88%', once: true },
        onComplete: () => split.revert(),
      });
      return () => split.revert();
    });
  }, { scope: ref });
  return <T ref={ref} className={className}>{children}</T>;
}
