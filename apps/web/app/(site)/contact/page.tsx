import type { Metadata } from 'next';
import { JsonLd, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { Check } from '@/components/icons';
import { Note, Section } from '@/components/ui';
import { ContactForm } from '@/components/contact-form';

const TITLE = 'Contact : écrire à l’équipe';
const DESCRIPTION = 'Une question sur OrfèSync, l’essai gratuit, le livre de police ou vos données ? Écrivez-nous, nous vous répondons rapidement.';
export const metadata: Metadata = pageMeta({ path: '/contact', title: TITLE, description: DESCRIPTION });

export default function Contact() {
  return (
    <>
    <JsonLd data={[webPageLd('/contact', TITLE, DESCRIPTION), breadcrumbLd([{ name: 'Contact', path: '/contact' }])]} />
    <Section className="cols gap-y-12 pt-32 lg:pt-44">
      <div className="col-span-full lg:col-span-5">
        <Note rotate={-3}>contact</Note>
        <h1 className="display mt-6 text-[52px] sm:text-[84px]">Une question ? <span className="text-garnet-600">Écrivez-nous.</span></h1>
        <p className="mt-8 max-w-[440px] text-[17px] leading-relaxed text-ink/70">Avant l’essai, pendant, ou simplement par curiosité : nous lisons chaque message et vous répondons rapidement.</p>
        <ul className="mt-10 border-t border-dashed border-garnet-400/60 text-[16px]">
          {['Une vraie personne vous répond, pas un robot', 'Réponse directement dans votre boîte mail', 'Pas besoin de compte pour nous écrire'].map((x) => <li key={x} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-3.5"><Check className="mt-0.5 size-5 text-garnet-600" strokeWidth={1.5} />{x}</li>)}
        </ul>
      </div>
      <div className="col-span-full lg:col-span-6 lg:col-start-7 lg:pt-10">
        <ContactForm />
      </div>
    </Section>
    </>
  );
}
