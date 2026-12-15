import Link from 'next/link';
import { Logo } from '@/components/logo';
import { CTA } from '@/components/ui';
import { SOCIAL } from '@/social';
import { APP_URL, SIGNUP_URL } from '@/lib';

const ICONS: Record<string, React.ReactNode> = {
  Instagram: <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>,
};

const COLS: [string, [string, string][]][] = [
  ['Produit', [['/logiciel-gestion-atelier-bijoux', 'Logiciel pour atelier de bijoux'], ['/fonctionnalites', 'Fonctionnalités'], ['/vos-donnees', 'Vos données'], ['/fonctionnalites/boutique-en-ligne', 'Boutique en ligne'], ['/site-internet', 'Votre site internet'], ['/tarifs', 'Tarifs'], ['/catalogue-de-depot', 'Catalogue de dépôt'], ['/boutiques', 'Pour les boutiques'], ['/contact', 'Contact']]],
  ['Ressources', [['/aide', 'Centre d’aide'], ['/aide/nouveautes', 'Nouveautés'], ['/ressources', 'Guides pour créateurs de bijoux'], [SIGNUP_URL, 'Essai gratuit'], [`${APP_URL}/login`, 'Se connecter']]],
  ['Légal', [['/mentions-legales', 'Mentions légales'], ['/confidentialite', 'Confidentialité'], ['/cgu', 'CGU'], ['/cgv', 'CGV']]],
];

/** Footer classique : 100 % grenat, lignes verticales de la grille par-dessus. */
export function SiteFooter() {
  return (
    <footer className="footer-rules relative bg-garnet-600 text-white">
      <div className="wrap cols gap-y-12 pt-20 pb-14 lg:pt-24">
        <div className="col-span-full lg:col-span-4">
          <Logo dark />
          <p className="mt-6 max-w-[340px] text-[16px] leading-relaxed text-white/75">Tout votre atelier de bijoux dans une seule app : matière, fabrication, confiés, ventes, livre de police.</p>
          <div className="mt-8"><CTA href={SIGNUP_URL} variant="light">Essai gratuit</CTA></div>
          {SOCIAL.length > 0 && <ul className="mt-8 flex gap-3">
            {SOCIAL.map((s) => (
              <li key={s.name}>
                <a href={s.url} target="_blank" rel="noopener me" aria-label={`OrfèSync sur ${s.name}`} className="grid size-10 place-items-center border border-white/25 text-white/85 transition-colors hover:border-white hover:text-white">{ICONS[s.name]}</a>
              </li>
            ))}
          </ul>}
        </div>
        {COLS.map(([h, links], i) => (
          <div key={h} className={`col-span-2 md:col-span-2 ${i === 0 ? 'lg:col-start-6' : ''} lg:col-span-2`}>
            <p className="hand text-[20px] text-white/60">{h}</p>
            <ul className="mt-4 space-y-2.5 text-[15px]">
              {links.map(([href, l]) => (
                <li key={href}>
                  {href.startsWith('http')
                    ? <a href={href} className="text-white/85 transition-colors hover:text-white">{l}</a>
                    : <Link href={href} className="text-white/85 transition-colors hover:text-white">{l}</Link>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/15">
        <div className="wrap flex flex-wrap items-center justify-between gap-3 py-6 text-[13px] text-white/60">
          <p>© {new Date().getFullYear()} OrfèSync — <a href="https://soboweb.agency" target="_blank" rel="noopener" className="transition-colors hover:text-white">SOBO</a></p>
          <p className="hand text-[18px] text-white/70">fait avec soin, pour les ateliers de bijoux</p>
        </div>
      </div>
    </footer>
  );
}
