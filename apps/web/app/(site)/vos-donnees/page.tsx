import type { Metadata } from 'next';
import { JsonLd, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { Cloud, Folder, Laptop, Server, ShieldCheck, WifiOff } from '@/components/icons';
import { CTA, H2, Note, PageHero, Section } from '@/components/ui';
import { FaqFolder } from '@/components/faq';
import { SceneFrame } from '@/components/scene-frame';
import { SIGNUP_URL } from '@/lib';

const TITLE = 'Vos données : votre Drive, le Cloud OrfèSync ou votre appareil';
const DESCRIPTION = 'Où vivent les données de votre atelier avec OrfèSync : sauvegarde dans votre propre Google Drive (recommandé), OneDrive ou Nextcloud, dans le Cloud OrfèSync, ou uniquement sur votre appareil. Tout fonctionne hors ligne.';
export const metadata: Metadata = pageMeta({ path: '/vos-donnees', title: TITLE, description: DESCRIPTION });

const CHOICES = [
  { icon: Cloud, title: 'Votre Drive', tag: 'recommandé', text: 'Google Drive, OneDrive ou Nextcloud : tout l’atelier, photos comprises, va dans un dossier « OrfèSync » de votre propre compte, à côté de vos autres fichiers. Vous gardez la main sur le stockage.', points: ['Connexion en un clic', 'Synchronisation entre vos appareils', 'Fichiers chez vous, pas chez nous'] },
  { icon: Server, title: 'Cloud OrfèSync', tag: '', text: 'Pas de Drive, ou pas envie de le connecter ? Sauvegarde et synchronisation entre votre ordinateur, votre téléphone et votre tablette, chez nous, sans rien configurer.', points: ['Synchronisation automatique', 'Historique des sauvegardes', 'Rien à connecter'] },
  { icon: Laptop, title: 'Sur cet appareil', tag: '', text: 'Rien ne sort de l’appareil. Vous exportez vous-même le fichier de sauvegarde, sur une clé ou un disque, aussi souvent que vous le voulez.', points: ['Aucune copie ailleurs', 'Un seul appareil', 'Sauvegarde manuelle à prévoir'] },
] as const;

const POINTS = [
  [WifiOff, 'Hors ligne d’abord', 'L’app travaille sur votre appareil : un achat à l’atelier, une vente au salon sans réseau. La synchronisation suit quand le réseau revient.'],
  [Folder, 'Exportable à tout moment', 'Fichier de sauvegarde complet, ou exports lisibles (CSV, PDF) pour votre comptable : même en fin d’essai, même si vous arrêtez.'],
  [ShieldCheck, 'Ce qui est publié, vous le choisissez', 'Votre vitrine, le portail d’un dépôt, une facture envoyée : seules ces publications passent par nos serveurs. Chacune se retire d’un clic.'],
] as const;

export default function Data() {
  return (
    <>
      <JsonLd data={[webPageLd('/vos-donnees', TITLE, DESCRIPTION), breadcrumbLd([{ name: 'Vos données', path: '/vos-donnees' }])]} />
      <PageHero eyebrow="vos données" aside="à vous de choisir" title={<>Vos données, <span className="text-garnet-600">là où vous le décidez.</span></>} intro="OrfèSync fonctionne sur votre appareil. La sauvegarde part dans votre propre Drive (Google Drive, OneDrive, Nextcloud), dans le Cloud OrfèSync si vous préférez, ou nulle part ailleurs. Vous pouvez changer d’avis à tout moment." />
      <div className="wrap pt-14 lg:pt-20">
        <SceneFrame station={8} className="h-[62vh] min-h-[380px]">
          <p className="absolute right-5 bottom-5 bg-white/90 px-3 py-1.5 text-[14px] font-medium text-garnet-900">Tout l’atelier sur votre appareil. Sauvegardé là où vous choisissez.</p>
        </SceneFrame>
      </div>
      <Section>
        <Note rotate={-3}>trois choix</Note>
        <H2 className="mt-5 mb-12 lg:w-[calc(var(--colw)*8)]">Où part la sauvegarde ? <span className="text-garnet-600">Vous choisissez.</span></H2>
        <div className="cols gap-y-6">
          {CHOICES.map((c, i) => (
            <div key={c.title} className={`${i === 0 ? 'sheet-garnet' : 'sheet'} grain relative col-span-full p-8 md:col-span-4 lg:col-span-4 lg:p-10`}>
              {c.tag && <span className="hand absolute -top-4 right-6 rotate-[3deg] bg-white px-2.5 py-0.5 text-[18px] text-garnet-600 shadow-sm">{c.tag}</span>}
              <c.icon className={`size-8 ${i === 0 ? 'text-white' : 'text-garnet-600'}`} strokeWidth={1.1} />
              <p className="mt-8 text-[24px] font-medium tracking-tight">{c.title}</p>
              <p className={`mt-3 text-[15px] leading-relaxed ${i === 0 ? 'text-white/75' : 'text-ink/65'}`}>{c.text}</p>
              <ul className={`mt-6 border-t border-dashed ${i === 0 ? 'border-white/30' : 'border-garnet-200'}`}>
                {c.points.map((p) => <li key={p} className={`border-b border-dashed py-2.5 text-[14.5px] ${i === 0 ? 'border-white/30' : 'border-garnet-200'}`}>{p}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <Section className="pt-0">
        <div className="grid border-t border-r border-line md:grid-cols-3">
          {POINTS.map(([I, t, d], i) => (
            <div key={t} className="border-b border-l border-line bg-white p-8">
              <div className="flex items-start justify-between"><I className="size-7 text-garnet-600" strokeWidth={1.1} /><span className="hand text-[20px] text-muted">{i + 1}</span></div>
              <p className="mt-10 text-[21px] font-medium tracking-tight">{t}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/65">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 text-center"><CTA href={SIGNUP_URL}>Essayer OrfèSync</CTA></div>
      </Section>
      <FaqFolder tab="Données" items={[
        ['Qui peut voir les données de mon atelier ?', 'Vous, sur vos appareils. Avec le Cloud OrfèSync, vos sauvegardes sont stockées sur nos serveurs ; l’équipe n’y accède pas pour son usage. Avec votre Drive, elles sont chez votre fournisseur de stockage.'],
        ['Que se passe-t-il si je perds mon téléphone ?', 'Avec le Cloud OrfèSync ou votre Drive : connectez-vous sur un nouvel appareil, tout revient. Avec « Sur cet appareil » : importez votre dernier fichier de sauvegarde.'],
        ['Puis-je passer de mon Drive au Cloud OrfèSync, ou l’inverse ?', 'Oui, à tout moment, dans Réglages › Stockage. OrfèSync copie vos données au nouvel endroit avant de confirmer le changement.'],
        ['Les photos de pièces d’identité des vendeurs sont-elles publiées ?', 'Jamais. Elles restent avec vos données d’atelier, à l’endroit que vous avez choisi. Seul ce que vous publiez volontairement (vitrine, portail boutique) est visible en ligne.'],
      ]} />
    </>
  );
}
