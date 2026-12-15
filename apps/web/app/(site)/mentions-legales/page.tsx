import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL, legalAddress } from '@/legal';
import { H, LegalPage, Mail } from '@/components/legal-page';
import { pageMeta } from '@/seo';

export const metadata: Metadata = pageMeta({ path: '/mentions-legales', title: 'Mentions légales', description: `Mentions légales du site orfesync.fr, édité par ${LEGAL.company}.` });

export default function Page() {
  return (
    <LegalPage eyebrow="informations légales" title="Mentions légales">
      <H>Éditeur du site</H>
      <dl>
        <dt>Société</dt><dd>{LEGAL.company}, {LEGAL.form}</dd>
        <dt>Siège social</dt><dd>{legalAddress()}</dd>
        <dt>NIPC</dt><dd>{LEGAL.nipc}</dd>
        <dt>TVA intracom.</dt><dd>{LEGAL.vat}</dd>
        <dt>Immatriculation</dt><dd>{LEGAL.registry}</dd>
        <dt>Capital social</dt><dd>{LEGAL.capital}</dd>
        <dt>Publication</dt><dd>Directeur de la publication : {LEGAL.director}</dd>
        <dt>Contact</dt><dd><Mail /></dd>
      </dl>
      <p>OrfèSync est une marque et un service exploités par {LEGAL.company}.</p>

      <H>Hébergement</H>
      <p>Le site orfesync.fr et l’application sont hébergés par <strong>{LEGAL.host.name}</strong>, {LEGAL.host.address} (<a href={LEGAL.host.url} target="_blank" rel="noopener">{LEGAL.host.url.replace('https://', '')}</a>).</p>
      <p>Les données des comptes (identité, e-mail, abonnement) et les publications sont stockées par Neon (base de données PostgreSQL) dans un centre de données situé dans l’Union européenne (Francfort, Allemagne). Les sauvegardes du Cloud OrfèSync sont stockées sur Cloudflare R2 [à compléter : région de stockage].</p>

      <H>Propriété intellectuelle</H>
      <p>L’ensemble des éléments du site (textes, illustrations, scènes 3D, logo, interface, code) est la propriété de {LEGAL.company} ou fait l’objet d’une autorisation d’utilisation. Toute reproduction sans autorisation écrite préalable est interdite. Les ateliers d’exemple présentés sur le site sont fictifs.</p>
      <p>Les vitrines publiées sur orfesync.fr/a/… sont éditées par les ateliers qui les publient, responsables de leur contenu.</p>

      <H>Contenus d’information</H>
      <p>Les guides du <Link href="/aide">centre d’aide</Link> et les articles des <Link href="/ressources">ressources</Link> sont fournis à titre informatif. Ils ne constituent ni un conseil juridique, fiscal ou comptable, et ne remplacent pas l’avis d’un professionnel ou de l’administration (bureau de garantie, URSSAF). Les règles citées évoluent : vérifiez-les auprès des sources officielles.</p>

      <H>Données personnelles et cookies</H>
      <p>Le traitement de vos données personnelles est décrit dans notre <Link href="/confidentialite">politique de confidentialité</Link>. Le site n’utilise aucun cookie publicitaire ni traceur tiers ; la mesure d’audience est réalisée sans cookie.</p>

      <H>Droit applicable</H>
      <p>Les présentes mentions sont régies par le droit de l’Union européenne et, à défaut, par le droit portugais. Pour toute question : <Mail />.</p>
    </LegalPage>
  );
}
