import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL, legalAddress } from '@/legal';
import { H, LegalPage, Mail } from '@/components/legal-page';
import { pageMeta } from '@/seo';

export const metadata: Metadata = pageMeta({ path: '/confidentialite', title: 'Politique de confidentialité', description: 'Quelles données OrfèSync traite, pourquoi, combien de temps, où elles sont stockées, et vos droits.' });

/** Texte de travail, à faire relire avant la mise en ligne. */
export default function Page() {
  return (
    <LegalPage eyebrow="vos données personnelles" title="Politique de confidentialité" intro={<>En bref : les données de votre atelier sont à vous, et vous choisissez où elles sont sauvegardées. Nous traitons ce qui est nécessaire à votre compte, à votre abonnement et aux publications que vous décidez de faire.</>}>
      <H>Responsable du traitement</H>
      <p>{LEGAL.company}, {legalAddress()} — contact : <Mail />.</p>
      <p>Pour les données personnelles que vous enregistrez dans OrfèSync (clientes, vendeurs et leurs pièces d’identité, boutiques), vous êtes <strong>responsable de traitement</strong> ; lorsque vous utilisez le Cloud OrfèSync, {LEGAL.company} agit comme <strong>sous-traitant</strong> pour leur stockage. [à compléter : accord de sous-traitance (article 28 RGPD).]</p>

      <H>Les données de votre atelier</H>
      <p>L’application fonctionne sur votre appareil. Selon votre choix de stockage :</p>
      <ul>
        <li><strong>Cloud OrfèSync</strong> : vos sauvegardes sont stockées sur nos serveurs, dans un espace réservé à votre compte. L’équipe n’y accède pas, sauf à votre demande expresse pour une assistance.</li>
        <li><strong>Votre Drive</strong> (Google Drive, OneDrive, Nextcloud) : vos sauvegardes sont envoyées dans un dossier « OrfèSync » de votre compte ; nous conservons seulement le jeton de connexion, chiffré, que vous pouvez révoquer à tout moment.</li>
        <li><strong>Sur cet appareil</strong> : rien n’est envoyé.</li>
      </ul>

      <H>Ce que nous traitons, et pourquoi</H>
      <ul>
        <li><strong>Compte</strong> : nom, e-mail, nom de l’atelier, informations d’abonnement et de facturation, journaux techniques de connexion. Base légale : exécution du contrat ; intérêt légitime pour la sécurité.</li>
        <li><strong>Publications</strong> (vitrine, portail boutique, factures envoyées par lien) : uniquement le contenu que vous choisissez de publier. Chaque publication se retire d’un clic.</li>
        <li><strong>Demande de sur-mesure</strong> envoyée depuis une vitrine : nom, e-mail et message du visiteur, transmis par e-mail à l’atelier concerné. [à compléter : durée de conservation éventuelle côté serveur.]</li>
        <li><strong>Formulaire de contact</strong> : nom, e-mail et message, pour vous répondre.</li>
        <li><strong>E-mails de service</strong> : inscription, connexion, factures, notifications que vous avez activées.</li>
        <li><strong>Mesure d’audience</strong> : statistiques de visite agrégées (Cloudflare Web Analytics), <strong>sans cookie</strong>. Base légale : intérêt légitime.</li>
      </ul>

      <H>Durées de conservation</H>
      <ul>
        <li>Compte : pendant toute la durée d’utilisation, puis suppression dans les 90 jours suivant la clôture, hors données que la loi nous oblige à conserver (factures d’abonnement).</li>
        <li>Sauvegardes du Cloud OrfèSync : supprimées avec le compte. [à compléter : durée exacte après clôture.]</li>
        <li>Messages de contact : 12 mois après le dernier échange.</li>
        <li>Journaux techniques : 12 mois au maximum.</li>
      </ul>

      <H>Sous-traitants</H>
      <ul>
        <li>Cloudflare (hébergement du site et de l’application, stockage des sauvegardes, anti-spam Turnstile, mesure d’audience) ;</li>
        <li>Neon (base de données des comptes et des publications, Union européenne) ;</li>
        <li>Resend (envoi des e-mails) ;</li>
        <li>Stripe (paiement des abonnements) ;</li>
        <li>[à compléter : fournisseur du cours des métaux, si des données y transitent.]</li>
      </ul>
      <p>Certains de ces prestataires sont établis aux États-Unis : les transferts éventuels sont encadrés par les clauses contractuelles types de la Commission européenne et/ou le cadre de protection des données UE–États-Unis.</p>

      <H>Cookies</H>
      <p>Le site vitrine ne dépose aucun cookie publicitaire ni de mesure d’audience. L’application utilise uniquement des cookies nécessaires (session de connexion, sécurité).</p>

      <H>Vos droits</H>
      <p>Vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité de vos données. Écrivez-nous à <Mail /> : nous répondons sous un mois au plus.</p>
      <p>Vous pouvez aussi introduire une réclamation auprès d’une autorité de contrôle : la CNPD au Portugal (siège de l’éditeur) ou la <a href="https://www.cnil.fr" target="_blank" rel="noopener">CNIL</a> en France. Voir aussi <Link href="/vos-donnees">Vos données</Link>.</p>
    </LegalPage>
  );
}
