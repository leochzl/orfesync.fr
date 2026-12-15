'use client';
import { usePathname, useRouter } from 'next/navigation';
import { queueScroll, scrollToId } from '@/components/motion/scroll-to';
import { CtaInner, ctaClass, type Variant } from '@/components/ui';

/**
 * Lien vers une section (`to` = id) qui fait défiler la page en douceur, sans « # » dans l'URL.
 * `href` : page de la section, si elle n'est pas la page courante.
 * `cta` : rendu bouton (même style que CTA).
 */
export function ScrollLink({ to, href, cta, className, children }: { to: string; href?: string; cta?: Variant; className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const page = href ?? pathname;
  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (page === pathname) { scrollToId(to); return; }
    queueScroll(to);
    router.push(page);
  };
  return (
    <a href={page} onClick={onClick} className={cta ? ctaClass(cta, className) : className}>
      {cta ? <CtaInner variant={cta}>{children}</CtaInner> : children}
    </a>
  );
}
