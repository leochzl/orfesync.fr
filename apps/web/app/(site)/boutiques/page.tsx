import type { Metadata } from 'next';
import { JsonLd, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { CalendarCheck2, ClipboardList, FileText, Globe, Lock, Receipt } from '@/components/icons';
import { CTA, H2, Note, PageHero, Section } from '@/components/ui';
import { FaqFolder } from '@/components/faq';
import { SIGNUP_URL } from '@/lib';

const TITLE = 'Boutiques et dépôts-ventes : le portail des créateurs OrfèSync';
const DESCRIPTION = 'Vous accueillez des bijoux en dépôt ? Avec le portail OrfèSync de vos créateurs, chaque vente se déclare d’un geste, sans tableau ni compte à créer, et les relevés arrivent tout prêts.';
export const metadata: Metadata = pageMeta({ path: '/boutiques', title: TITLE, description: DESCRIPTION });

const STEPS = [
  ['La créatrice vous confie ses pièces', 'Elle vous remet le bon de dépôt (signé à l’écran ou sur papier) et vous envoie, par e-mail, le lien privé du dépôt.'],
  ['Une pièce part ? Touchez « Vendue »', 'Sur le portail, chaque pièce a sa photo, sa référence et son prix public. Un geste suffit, depuis la caisse ou le téléphone.'],
  ['Le relevé est déjà fait', 'La créatrice voit la vente arriver dans son atelier. À l’échéance, le relevé et la facture de règlement se préparent tout seuls.'],
] as const;

const POINTS = [
  [ClipboardList, 'Plus de tableau à tenir', 'Fini le cahier de dépôt et le fichier à renvoyer chaque mois : la liste des pièces est à jour sur le portail.'],
  [Lock, 'Sans compte, sans mot de passe', 'Un lien privé par dépôt, à garder pour vous. Rien à installer, rien à payer pour la boutique.'],
  [Receipt, 'Des relevés propres', 'Pièces vendues, revenues, montant dû : un relevé clair au format PDF, envoyé par la créatrice.'],
  [CalendarCheck2, 'Les échéances rappelées', 'La créatrice peut vous envoyer un rappel avant la fin du dépôt, avec la liste des pièces encore chez vous.'],
  [FileText, 'Vos ventes déclarées, datées', 'Chaque déclaration est horodatée ; une erreur s’annule pendant 24 heures, ensuite la créatrice la corrige.'],
  [Globe, 'Imprimable', 'Besoin d’une liste papier pour l’inventaire ? Le portail s’imprime proprement.'],
] as const;

export default function Shops() {
  return (
    <>
      <JsonLd data={[webPageLd('/boutiques', TITLE, DESCRIPTION), breadcrumbLd([{ name: 'Boutiques', path: '/boutiques' }])]} />
      <PageHero
        eyebrow="boutiques et dépôts-ventes"
        aside="gratuit pour la boutique"
        title={<>Vos dépôts de bijoux, <span className="text-garnet-600">déclarés d’un geste.</span></>}
        intro="Vous accueillez les créations de plusieurs créatrices et créateurs ? Quand ils utilisent OrfèSync, chaque dépôt a son portail : la liste des pièces, un bouton « Vendue », et les relevés qui se font tout seuls."
      />
      <Section>
        <Note rotate={-3}>comment ça marche</Note>
        <H2 className="mt-5 mb-12 lg:w-[calc(var(--colw)*8)]">Trois étapes, <span className="text-garnet-600">aucune saisie en double.</span></H2>
        <div className="cols gap-y-6">
          {STEPS.map(([t, d], i) => (
            <div key={t} className={`${i === 1 ? 'sheet-garnet' : 'sheet'} grain relative col-span-full p-8 md:col-span-4 lg:col-span-4 lg:p-10`}>
              <span className={`hand text-[22px] ${i === 1 ? 'text-white/70' : 'text-garnet-600'}`}>{i + 1}</span>
              <p className="mt-6 text-[22px] font-medium tracking-tight">{t}</p>
              <p className={`mt-3 text-[15px] leading-relaxed ${i === 1 ? 'text-white/75' : 'text-ink/65'}`}>{d}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section className="pt-0">
        <div className="grid border-t border-r border-line md:grid-cols-3">
          {POINTS.map(([I, t, d]) => (
            <div key={t} className="border-b border-l border-line bg-white p-8">
              <I className="size-7 text-garnet-600" strokeWidth={1.1} />
              <p className="mt-8 text-[21px] font-medium tracking-tight">{t}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/65">{d}</p>
            </div>
          ))}
        </div>
        <div className="sheet grain mx-auto mt-16 max-w-3xl p-8 text-center sm:p-10">
          <p className="text-[24px] font-medium tracking-tight">Demandez le portail à vos créateurs.</p>
          <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed text-ink/65">Il est inclus dans OrfèSync, l’app des ateliers de bijoux. Un créateur que vous accueillez n’est pas encore équipé ? Parlez-lui de cette page : il peut l’essayer gratuitement.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <CTA href={SIGNUP_URL}>Je suis créatrice ou créateur</CTA>
            <CTA href="/fonctionnalites" variant="ghost">Découvrir OrfèSync</CTA>
          </div>
        </div>
      </Section>
      <FaqFolder tab="Boutiques" items={[
        ['La boutique doit-elle payer ou créer un compte ?', 'Non. Le portail est fourni par la créatrice ; la boutique ouvre simplement le lien privé qu’elle reçoit par e-mail.'],
        ['Que voit la boutique sur le portail ?', 'Le nom de l’atelier, le numéro et les dates du dépôt, les pièces (photo, référence, désignation, prix public) et les ventes déjà déclarées. Jamais les coûts ni les prix pro de la créatrice.'],
        ['Et si je me trompe de pièce ?', 'Une déclaration s’annule sur le portail pendant 24 heures. Au-delà, prévenez la créatrice : elle corrige de son côté.'],
        ['Le lien expire-t-il ?', 'Oui, quelque temps après l’échéance du dépôt, et la créatrice peut le retirer à tout moment.'],
      ]} />
    </>
  );
}
