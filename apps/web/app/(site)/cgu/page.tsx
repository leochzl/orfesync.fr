import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL, legalAddress } from '@/legal';
import { H, LegalPage, Mail } from '@/components/legal-page';
import { pageMeta } from '@/seo';

export const metadata: Metadata = pageMeta({ path: '/cgu', title: 'Conditions générales d’utilisation', description: 'Conditions d’utilisation du site orfesync.fr et de l’application OrfèSync : compte, données, publications, responsabilités.' });

/** Texte de travail, à faire relire par un juriste avant la mise en ligne. */
export default function Page() {
  return (
    <LegalPage eyebrow="conditions d’utilisation" title="Conditions générales d’utilisation" intro={<>Ces conditions encadrent l’utilisation du site orfesync.fr et du service OrfèSync, édité par {LEGAL.company} ({legalAddress()}). Créer un compte ou utiliser le service vaut acceptation de ces conditions. Les conditions de l’abonnement figurent dans les <Link href="/cgv">conditions générales de vente</Link>.</>}>
      <H>Le service</H>
      <p>OrfèSync est un logiciel d’atelier destiné aux créatrices et créateurs de bijoux : matière et achats, fontes, fabrication et prix, pièces et étiquettes, commandes, dépôts en boutique, salons, factures, registres (dont le livre de police) et suivi comptable, ainsi qu’une vitrine publique facultative. Il fonctionne dans le navigateur, y compris hors ligne.</p>
      <p>OrfèSync est une <strong>aide à la gestion</strong>. Les calculs (poids, perte au feu, coût de revient, prix, commissions, montants à déclarer) et les registres produits dépendent des informations saisies. L’utilisatrice reste seule responsable de ses déclarations, de ses obligations réglementaires et fiscales et de ses choix professionnels. Le format du livre de police proposé doit être validé par l’utilisatrice auprès de l’administration compétente (bureau de garantie) ; OrfèSync ne garantit pas qu’il réponde à toutes les exigences applicables à sa situation.</p>

      <H>Accès et compte</H>
      <p>Le service s’adresse aux professionnels et aux personnes exerçant une activité de création de bijoux. L’utilisatrice s’engage à fournir des informations exactes et à garder confidentiels ses identifiants.</p>

      <H>Données de l’atelier</H>
      <p>Les données saisies dans OrfèSync (matière, pièces, clients, vendeurs, factures, registres, photos) appartiennent à l’utilisatrice. Elle choisit où elles sont sauvegardées : Cloud OrfèSync, son propre service de stockage (Google Drive, OneDrive, Nextcloud) ou uniquement son appareil. Elle peut les exporter à tout moment, dans des formats ouverts.</p>
      <p>Lorsque l’utilisatrice enregistre des données personnelles de tiers (clientes, vendeurs, pièces d’identité, boutiques), elle en est <strong>responsable de traitement</strong> et s’engage à respecter la réglementation applicable (information des personnes, durées de conservation). Le traitement de ses propres données est décrit dans la <Link href="/confidentialite">politique de confidentialité</Link>.</p>
      <p>Avec le stockage « Sur cet appareil », l’utilisatrice est seule responsable de ses sauvegardes.</p>

      <H>Publications</H>
      <p>L’utilisatrice peut publier une vitrine (orfesync.fr/a/…), partager un portail avec une boutique dépositaire ou envoyer une facture par lien. Seules les informations qu’elle choisit sont publiées ; elle peut retirer chaque publication à tout moment. Elle garantit disposer des droits sur les textes et photos publiés et s’engage à ne rien publier d’illicite ou de trompeur.</p>

      <H>Utilisation acceptable</H>
      <p>L’utilisatrice s’engage à utiliser le service conformément à la loi. Toute tentative d’atteinte à la sécurité du service, d’accès aux données d’autres utilisateurs ou d’usage abusif des formulaires publics est interdite.</p>

      <H>Disponibilité et évolutions</H>
      <p>Nous faisons nos meilleurs efforts pour assurer la disponibilité du service ; l’application continue de fonctionner hors ligne sur l’appareil de l’utilisatrice. Le service évolue régulièrement ; aucune évolution ne supprime l’accès de l’utilisatrice à ses données. Les paramètres réglementaires affichés (taux, seuils, échéances) sont datés et fournis à titre indicatif.</p>

      <H>Responsabilité</H>
      <p>{LEGAL.company} est tenue d’une obligation de moyens. Sa responsabilité ne saurait être engagée en cas de perte de données liée à l’absence de sauvegarde, d’erreur de saisie, de calcul fondé sur des données inexactes, ou d’usage contraire aux présentes conditions. [à compléter : plafond de responsabilité, après relecture juridique.]</p>

      <H>Suspension et clôture</H>
      <p>L’utilisatrice peut clôturer son compte à tout moment depuis l’application ou en écrivant à <Mail />, après avoir exporté ses données. En cas de manquement grave aux présentes conditions, l’accès peut être suspendu après information préalable.</p>

      <H>Droit applicable et litiges</H>
      <p>Les présentes conditions sont régies par le droit portugais, sous réserve des dispositions impératives applicables. En cas de difficulté, contactez-nous d’abord à <Mail /> : nous cherchons toujours une solution amiable.</p>
    </LegalPage>
  );
}
