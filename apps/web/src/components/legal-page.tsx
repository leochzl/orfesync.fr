import { frDate } from '@/content';
import { LEGAL } from '@/legal';
import { Note, Section } from '@/components/ui';

/** Gabarit des documents juridiques : titre, date de mise à jour, sections numérotées lisibles. */
export function LegalPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Section narrow className="pt-36 pb-28 lg:pt-44">
      <Note rotate={-3}>{eyebrow}</Note>
      <h1 className="display mt-6 text-[44px] sm:text-[60px]">{title}</h1>
      <p className="mt-4 font-mono text-[12px] text-muted">Dernière mise à jour : {frDate(LEGAL.updated)}</p>
      {intro && <p className="mt-6 text-[17px] leading-relaxed text-ink/70">{intro}</p>}
      <div className="legal mt-10">{children}</div>
    </Section>
  );
}

export const H = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;
export const Mail = () => <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>;
