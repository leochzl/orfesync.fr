/**
 * Fonctionnalités d'OrfèSync (docs/1_PRD.md §5–6, docs/8_SITE_SCENE_3D.md §1) : 9 blocs sur /fonctionnalites,
 * une page détaillée par bloc. `station` = vue de la scène 3D (components/three/desk-scene.ts), `moment` = animation.
 *
 * Règles de rédaction : aucun nom de concurrent ; aucune règle juridique ou fiscale présentée comme certaine
 * (livre de police, seuils, taux : « à faire valider ») ; jamais « conforme » ; exemples tirés de l'atelier fictif
 * (src/demo-atelier.ts).
 */
import type { Moment } from '@/components/three/desk-scene';

export const FEATURES_UPDATED = '2026-12-09';

export interface Shot { src: string; alt: string; caption: string; w: number; h: number }

export interface FeaturePage {
  slug: string;
  /** Libellé (sous-navigation, cartes). */
  nav: string;
  /** Une phrase pour les cartes « les autres fonctionnalités ». */
  pitch: string;
  eyebrow: string;
  title: string;
  /** Fin du titre, mise en couleur. */
  accent: string;
  intro: string;
  aside: string;
  station: number;
  /** Animation 3D (sinon celle de la station). */
  moment?: Moment;
  seo: { title: string; description: string };
  /** Vue d'ensemble /fonctionnalites : texte et 3 points. */
  summary: string;
  points: string[];
  /** « Comment ça se passe » : 4 étapes, à côté de l'atelier 3D. */
  steps: { title: string; text: string }[];
  /** Captures réelles de l'app (à produire avec l'atelier d'exemple). */
  shots: Shot[];
  sectionsTitle: string;
  sections: { title: string; text: string; items?: string[] }[];
  /** Avant (carnet, tableur, mémoire) → avec OrfèSync. */
  before: [string, string][];
  goodToKnow?: string;
  /** Page du site qui approfondit un point de la fonctionnalité (maillage interne). */
  seeAlso?: { href: string; label: string; text: string };
  /** Guides /aide et articles /ressources liés. */
  guides: string[];
  articles: string[];
  faq: [string, string][];
}

export const FEATURE_PAGES: FeaturePage[] = [
  // ——————————————————————————————————————————— 1
  {
    slug: 'achat-vieux-bijoux',
    nav: 'Achat de vieux bijoux',
    pitch: 'Identité, pesée, paiement : l’achat entre au stock et au livre de police.',
    eyebrow: 'achats & récupérations',
    title: 'Une chaîne cassée au comptoir,',
    accent: 'notée en deux minutes.',
    intro: 'Une cliente vous apporte une bague, une chaîne cassée, des boucles dépareillées. Vous notez qui vend, vous photographiez sa pièce d’identité, vous pesez métal par métal et vous payez : l’achat entre dans votre stock de matière et dans votre livre de police, sans rien recopier.',
    aside: 'sur le téléphone',
    station: 1,
    moment: 'weigh',
    seo: { title: 'Achat de vieux bijoux à un particulier', description: 'Achetez de vieux bijoux à un particulier avec OrfèSync : identité du vendeur, pesée par métal et titre, paiement, reçu. L’achat alimente le stock et le livre de police.' },
    summary: 'Vieux bijoux de vide-grenier, lot d’un fournisseur ou bijoux d’une cliente : chaque achat se saisit sur le téléphone, pesée comprise. Le poids par métal et par titre part dans votre stock, et la ligne du livre de police s’écrit toute seule.',
    points: ['Identité du vendeur et photo de la pièce d’identité', 'Pesée par métal et titre (Au 750, Ag 925…)', 'Paiement noté, reçu prêt à remettre'],
    steps: [
      { title: 'Le vendeur', text: 'Nom, adresse, type et numéro de pièce d’identité, photo : un écran, pensé pour le téléphone posé sur l’établi.' },
      { title: 'La pesée', text: 'Chaque objet avec son métal, son titre et son poids. 18,42 g au total, trois lignes : bague or, chaîne et boucles en argent.' },
      { title: 'Le prix', text: 'OrfèSync affiche la valeur au cours du jour en repère. Vous fixez votre prix, ligne par ligne ou pour le lot.' },
      { title: 'Le paiement', text: 'Virement, chèque ou espèces : noté avec la date. L’achat entre au stock de matière et au livre de police.' },
    ],
    shots: [],
    sectionsTitle: 'Tout ce qui compte, au moment de l’achat.',
    sections: [
      { title: 'Le vendeur, une fois pour toutes', text: 'Un vendeur qui revient est retrouvé en trois lettres. Ses achats précédents sont listés sur sa fiche.', items: ['Photo de la pièce d’identité, gardée sur votre appareil', 'Particulier, professionnel ou cliente qui apporte sa matière'] },
      { title: 'Métal, titre, poids', text: 'Or 750, 585, 375, argent 925, 999, ou métal non précieux : chaque ligne porte son titre. Le poids fin se calcule tout seul.', items: ['Poids en grammes, au centième', 'Objets à refondre ou à revendre en l’état'] },
      { title: 'Le cours en repère', text: 'La valeur au cours du jour s’affiche à côté de votre prix, pour décider vite. C’est un repère : le prix reste le vôtre.', items: ['Cours mis à jour chaque jour', 'Valeur de votre stock de matière au cours'] },
      { title: 'La matière d’une cliente', text: 'Une cliente vous confie ses bijoux à transformer : la matière est pesée, photographiée, et un reçu est prêt à signer.', items: ['Restitution du poids utilisé sur la facture', 'Suivi dans la commande sur-mesure'] },
      { title: 'Les achats fournisseurs', text: 'Grain, fil, plaque, fournitures : saisis avec la facture du fournisseur, ils entrent au stock au bon poids.', items: ['Justificatif rangé avec l’achat', 'Prix d’achat mémorisé pour le coût de revient'] },
      { title: 'Au livre de police, sans recopier', text: 'Chaque achat de métal précieux crée sa ligne au livre de police, avec le vendeur et sa pièce d’identité.', items: ['Non modifiable : une erreur se corrige par une contre-écriture', 'Voir la page Livre de police'] },
    ],
    before: [
      ['Un carnet à spirale pour les achats, et la date oubliée une fois sur deux.', 'Une saisie guidée, datée, avec le vendeur et la pesée.'],
      ['Recopier chaque achat le soir dans le registre.', 'La ligne du livre de police s’écrit toute seule.'],
      ['Ne plus savoir combien de grammes d’argent attendent la fonte.', 'Le stock de matière à refondre, par métal et par titre.'],
      ['Un prix au jugé, sans regarder le cours.', 'La valeur au cours affichée à côté de votre prix.'],
    ],
    goodToKnow: 'L’achat de métaux précieux à des particuliers obéit à des règles (identité, moyens de paiement, tenue du registre) qui évoluent. OrfèSync vous aide à noter ce qu’il faut, mais ne remplace pas l’avis du bureau de garantie ou de votre conseil : vérifiez les obligations qui s’appliquent à votre activité.',
    guides: ['acheter-vieux-bijoux', 'livre-de-police'],
    articles: ['achat-or-particulier-bijoutier', 'livre-de-police-bijoutier'],
    faq: [
      ['Où est gardée la photo de la pièce d’identité ?', 'Avec vos données d’atelier, à l’endroit que vous avez choisi (votre Drive, le Cloud OrfèSync ou votre appareil). Elle n’est jamais publiée.'],
      ['Et si je me trompe de poids ?', 'Vous corrigez par une contre-écriture : l’achat d’origine reste visible, la correction aussi. Le stock et le livre de police restent justes.'],
      ['Puis-je acheter un lot sans peser objet par objet ?', 'Oui : une ligne par métal et par titre suffit. Le détail objet par objet reste possible si vous le souhaitez.'],
    ],
  },
  // ——————————————————————————————————————————— 2
  {
    slug: 'fonte',
    nav: 'Fonte',
    pitch: 'Ce qui entre au creuset, ce qui en sort, et la perte au feu calculée.',
    eyebrow: 'fontes',
    title: 'Ce qui entre au creuset,',
    accent: 'ce qui en sort.',
    intro: 'Vieux bijoux, chutes d’atelier, grain : vous choisissez ce qui part à la fonte, OrfèSync additionne. À la sortie, vous pesez le lingot, le fil ou la plaque. La perte au feu se calcule toute seule, et votre stock passe des chutes au lingot.',
    aside: 'or et argent séparés',
    station: 2,
    moment: 'melt',
    seo: { title: 'Fonte des métaux et perte au feu', description: 'Suivez vos fontes avec OrfèSync : entrées par métal et titre, sortie en lingot, fil ou plaque, perte au feu calculée, stock de matière à jour.' },
    summary: 'Une fonte, c’est une liste d’entrées et une sortie. Vous cochez ce qui part au creuset, vous pesez ce qui en sort : la perte au feu est calculée, le stock de matière se met à jour, et la fonte apparaît au livre de police.',
    points: ['Entrées choisies dans votre stock (achats, chutes, grain)', 'Sortie en lingot, fil ou plaque, au titre obtenu', 'Perte au feu calculée, en grammes et en %'],
    steps: [
      { title: 'Préparer', text: 'Fonte n° 12, argent 925 : la chaîne et les boucles achetées ce matin, plus 26,80 g de chutes. Total : 42,10 g.' },
      { title: 'Fondre', text: 'Au chalumeau, comme d’habitude. OrfèSync n’a rien à faire pendant ce temps : il attend la pesée.' },
      { title: 'Peser la sortie', text: 'Le lingot fait 41,32 g. Vous le saisissez, avec son titre et sa forme (lingot, fil, plaque).' },
      { title: 'Clôturer', text: 'Perte au feu : 0,78 g, soit 1,9 %. Les entrées sortent du stock, le lingot y entre, prêt pour la fabrication.' },
    ],
    shots: [],
    sectionsTitle: 'Votre matière suivie, du creuset à la pièce.',
    sections: [
      { title: 'Des entrées tirées du stock', text: 'Les achats et les chutes en attente de fonte sont listés par métal et par titre : vous cochez, OrfèSync additionne.', items: ['Or et argent fondus séparément', 'Ajout de grain pour corriger un titre'] },
      { title: 'Une sortie au titre obtenu', text: 'Lingot, fil ou plaque : chaque sortie a son poids et son titre. Elle devient une matière disponible pour vos lots.', items: ['Plusieurs sorties pour une même fonte', 'Référence de fonte reprise sur les lots'] },
      { title: 'La perte au feu', text: 'Calculée à chaque fonte, et suivie dans le temps : vous voyez si une méthode ou un creuset vous coûte plus que d’habitude.', items: ['En grammes et en pourcentage', 'Moyenne par métal'] },
      { title: 'Le stock se calcule', text: 'Vous ne tapez jamais un stock : il découle des entrées et des sorties. Une erreur se corrige par un mouvement contraire.', items: ['Historique complet de chaque gramme', 'Valeur au cours du jour'] },
      { title: 'Au livre de police', text: 'La fonte est notée dans le registre, avec ses entrées et sa sortie, si vous travaillez les métaux précieux.', items: ['Lien vers les achats d’origine'] },
      { title: 'Masquée en fantaisie', text: 'Vous ne travaillez que le laiton ou l’inox ? Le module Fontes se masque dans les réglages, sans rien perdre.' },
    ],
    before: [
      ['Une boîte de chutes dont on ne connaît plus le poids.', 'Les chutes pesées, par métal et par titre, prêtes à partir.'],
      ['La perte au feu estimée « à peu près ».', 'La perte calculée à chaque fonte, et sa moyenne.'],
      ['Un stock de matière tenu de tête.', 'Un stock qui se calcule tout seul, entrée par entrée.'],
      ['Ne plus savoir de quel achat vient un lingot.', 'Chaque lingot relié à ses entrées.'],
    ],
    guides: ['faire-une-fonte', 'acheter-vieux-bijoux'],
    articles: ['fonte-chutes-recuperation-metal', 'gestion-stock-matiere-bijoux'],
    faq: [
      ['Puis-je mélanger or et argent dans une fonte ?', 'OrfèSync vous le déconseille et l’affiche : une fonte a un métal. Pour corriger un titre, ajoutez du grain du même métal.'],
      ['Et si je ne pèse pas tout de suite ?', 'La fonte reste « en cours » : les entrées sont réservées, la sortie se saisit plus tard.'],
      ['La perte au feu est-elle déclarée quelque part ?', 'Elle est notée dans votre suivi et peut figurer au livre de police. Ce qu’il faut déclarer, et à qui, dépend de votre situation : vérifiez auprès du bureau de garantie.'],
    ],
  },
  // ——————————————————————————————————————————— 3
  {
    slug: 'fabrication-prix',
    nav: 'Fabrication & prix au cours',
    pitch: 'Des lots pesés, un coût de revient juste, des prix qui suivent le cours.',
    eyebrow: 'fabrication & prix',
    title: 'Le vrai coût d’une bague,',
    accent: 'au cours du jour.',
    intro: 'Un lot de fabrication, c’est un modèle, des tailles, une pesée et du temps : « 6 joncs martelés, T50 à T58, 38,40 g d’argent 925 ». OrfèSync en tire le coût de revient de chaque pièce, puis votre prix pro et votre prix public, avec vos coefficients. Et vous prévient quand le cours monte.',
    aside: 'au gramme près',
    station: 4,
    moment: 'ring',
    seo: { title: 'Lots de fabrication, coût de revient et prix au cours', description: 'Lots de fabrication pesés, coût de revient (matière au cours, fournitures, temps, frais), prix pro et public calculés, alerte quand le cours du métal monte.' },
    summary: 'Chaque modèle a ses déclinaisons et un poids de référence ; la consommation réelle se saisit par lot, d’après la pesée. Le coût de revient additionne matière au cours, fournitures, temps et frais ; vos coefficients donnent le prix pro et le prix public.',
    points: ['Lots multi-tailles, une seule pesée', 'Coût de revient : matière, fournitures, temps, frais', 'Alerte quand le cours rend un prix trop bas'],
    steps: [
      { title: 'Lancer le lot', text: 'Jonc martelé, collection Hiver : T50, T52, deux T54, T56, T58. La matière vient du lingot de la fonte n° 12.' },
      { title: 'Peser', text: '38,40 g d’argent 925 utilisés pour les six pièces. Le stock de matière baisse d’autant, les chutes y retournent.' },
      { title: 'Compter le temps', text: 'Au chronomètre ou à la main : 4 h 30 pour le lot. Votre taux horaire fait le reste.' },
      { title: 'Fixer les prix', text: 'Coût de revient 34,29 € pour un T54 ; ×1,8 pour les boutiques, ×2,6 au public : 62 € et 89 €, arrondis.' },
    ],
    shots: [],
    sectionsTitle: 'Des prix qui tiennent compte de tout.',
    sections: [
      { title: 'Modèles et déclinaisons', text: 'Un modèle, des tailles, des métaux, des finitions. Chaque déclinaison a son poids de référence et sa nomenclature.', items: ['Collections saisonnières', 'Photos par modèle'] },
      { title: 'Des lots, pas des estimations', text: 'La matière se pèse pour le lot entier. Refaire un modèle qui marche, c’est relancer son lot.', items: ['Étapes : mise en forme, brasure, polissage…', 'Pièces créées en stock à la fin du lot'] },
      { title: 'Le coût de revient', text: 'Matière au cours du jour ou à votre prix d’achat, fournitures à l’unité, temps × taux horaire, frais.', items: ['Détail ligne par ligne', 'Par pièce et par lot'] },
      { title: 'Prix pro et prix public', text: 'Vos coefficients, votre règle d’arrondi : les deux prix se calculent. Vous gardez la main sur chacun.', items: ['Coefficient par collection possible', 'Historique des prix'] },
      { title: 'Alerte de cours', text: 'Le cours de l’or monte de 3,8 % ? Les modèles dont la marge passe sous votre seuil sont listés, prêts à revoir.' },
      { title: 'Inventaire valorisé', text: 'Matière au cours, pièces finies au coût de revient, pièces en dépôt par boutique : un chiffre pour l’assurance ou le bilan.' },
    ],
    before: [
      ['Un prix fixé il y a deux ans, quand l’argent coûtait moins cher.', 'Un prix recalculé au cours, avec une alerte quand il devient trop bas.'],
      ['Le temps passé jamais compté.', 'Le temps de chaque lot, dans le coût de revient.'],
      ['Un tableur de prix que personne ne met à jour.', 'Des prix calculés à partir de vos coefficients.'],
      ['Refaire un modèle en devinant la matière nécessaire.', 'Le lot précédent sous les yeux, pesée comprise.'],
    ],
    guides: ['lancer-un-lot', 'configurer-son-atelier'],
    articles: ['calcul-prix-de-vente-bijou', 'cours-or-argent-prix-bijoux', 'gestion-stock-matiere-bijoux'],
    faq: [
      ['D’où vient le cours des métaux ?', 'D’un fournisseur de cours mis à jour chaque jour. C’est un repère pour vos calculs, pas un prix d’achat garanti.'],
      ['Puis-je utiliser mon prix d’achat au lieu du cours ?', 'Oui, au choix, réglage par réglage : cours du jour, ou prix réellement payé pour la matière.'],
      ['Et pour la bijouterie fantaisie ?', 'Tout fonctionne de la même façon, avec vos fournitures et vos métaux non précieux. Le cours ne s’affiche que pour l’or et l’argent.'],
    ],
  },
  // ——————————————————————————————————————————— 4
  {
    slug: 'etiquettes-inventaire',
    nav: 'Étiquettes QR & inventaire',
    pitch: 'Une petite étiquette par pièce, un inventaire au téléphone.',
    eyebrow: 'pièces & stock',
    title: 'Chaque pièce a son étiquette,',
    accent: 'l’inventaire se fait au téléphone.',
    intro: 'Chaque pièce finie reçoit une petite étiquette : référence, prix, QR code. Au retour d’un dépôt ou d’un salon, vous scannez avec l’appareil photo du téléphone : ce qui est là se coche, ce qui manque apparaît. Plus de liste papier à pointer.',
    aside: 'avec l’appareil photo',
    station: 5,
    moment: 'scan',
    seo: { title: 'Étiquettes QR et inventaire des bijoux', description: 'Imprimez des étiquettes QR pour chaque pièce, scannez-les avec votre téléphone pour l’inventaire, le retour de dépôt ou la caisse de salon.' },
    summary: 'Chaque pièce ou série a une référence, un emplacement et un statut (atelier, boutique, salon, vendue). Les étiquettes s’impriment par planche ; le scan au téléphone sert à l’inventaire, au retour de dépôt et à la caisse.',
    points: ['Étiquettes par planche : référence, prix, QR', 'Scan avec l’appareil photo du téléphone', 'Emplacement et statut de chaque pièce'],
    steps: [
      { title: 'Imprimer', text: 'À la fin d’un lot, les étiquettes des six joncs sont prêtes : une planche, imprimante de bureau ou d’étiquettes.' },
      { title: 'Ranger', text: 'Chaque pièce a son emplacement : atelier, vitrine, boîte de dépôt, valise de salon.' },
      { title: 'Scanner', text: 'Retour de Galets & Cie : vous ouvrez Scanner et passez le téléphone au-dessus du plateau. Chaque pièce se coche.' },
      { title: 'Conclure', text: '11 sur 14 scannées : 2 déclarées vendues par la boutique, 1 à chercher. Le stock est à jour.' },
    ],
    shots: [],
    sectionsTitle: 'Savoir où est chaque pièce.',
    sections: [
      { title: 'Des étiquettes discrètes', text: 'Référence, prix et QR tiennent sur une étiquette de bijou. Le gabarit s’adapte à vos planches.', items: ['Prix public ou prix pro', 'Réimpression à l’unité'] },
      { title: 'Le scan sans matériel', text: 'L’appareil photo du téléphone suffit. Pas de douchette à acheter, pas d’application à installer.' },
      { title: 'Emplacement et statut', text: 'Atelier, boutique, salon, vendue, chez la cliente : le statut se calcule à partir des mouvements de la pièce.', items: ['Historique de chaque pièce', 'Recherche par référence'] },
      { title: 'Inventaire de retour', text: 'Retour de dépôt ou de salon : ce qui est scanné revient au stock, ce qui manque est listé.', items: ['Écarts expliqués : vendue, manquante, abîmée'] },
      { title: 'Pièces uniques ou séries', text: 'Une étiquette par pièce unique, ou une référence pour une série de pièces identiques avec une quantité.' },
      { title: 'Certificat d’authenticité', text: 'Pour une pièce en or ou en argent : métal, titre, poids, poinçon et origine recyclée de la matière, en PDF ou carte imprimée.' },
    ],
    before: [
      ['Une liste papier à pointer au retour de chaque boutique.', 'Un scan au téléphone, pièce par pièce.'],
      ['Ne plus savoir dans quelle boutique est un collier.', 'L’emplacement de chaque pièce, en un coup d’œil.'],
      ['Des étiquettes écrites à la main.', 'Des planches imprimées à la fin du lot.'],
      ['Un inventaire de fin d’année qui prend un week-end.', 'Un stock déjà à jour, pièce par pièce.'],
    ],
    guides: ['etiquettes-et-scan', 'deposer-en-boutique'],
    articles: ['gestion-stock-matiere-bijoux', 'assurance-stock-bijoux'],
    faq: [
      ['Faut-il une imprimante spéciale ?', 'Non : une imprimante de bureau et des planches d’étiquettes suffisent. Une imprimante d’étiquettes est plus confortable si vous en avez beaucoup.'],
      ['Le scan marche-t-il hors ligne ?', 'Oui. Le scan et l’inventaire fonctionnent sans réseau ; la synchronisation se fait au retour du réseau.'],
      ['Puis-je étiqueter des pièces déjà faites ?', 'Oui : créez les pièces depuis le modèle, sans lot, et imprimez leurs étiquettes.'],
    ],
  },
  // ——————————————————————————————————————————— 5
  {
    slug: 'confies-portail',
    nav: 'Confiés & portail boutique',
    pitch: 'Vos dépôts en boutique, et un portail où la boutique déclare ses ventes.',
    eyebrow: 'confiés',
    title: 'Vos pièces en boutique,',
    accent: 'suivies sans relancer.',
    intro: 'Vous déposez quatorze pièces chez Galets & Cie, à Saint-Malo. OrfèSync prépare le bon de dépôt, suit l’échéance et la commission, et donne à la boutique un lien privé : elle y voit vos pièces et déclare une vente en un clic, sans créer de compte. Vous n’avez plus qu’à valider le relevé.',
    aside: 'sans compte côté boutique',
    station: 6,
    moment: 'box',
    seeAlso: { href: '/catalogue-de-depot', label: 'Le catalogue de dépôt', text: 'Envoyez à chaque boutique un catalogue à vos couleurs, photos et prix publics compris, et une page privée où elle indique ses ventes d’un geste.' },
    seo: { title: 'Dépôt-vente en boutique et portail dépositaire', description: 'Suivez vos bijoux en dépôt-vente : bon de dépôt, commission, échéance, portail où la boutique déclare ses ventes, relevé et facture préparés.' },
    summary: 'Chaque boutique dépositaire a ses conditions (commission, durée) et ses dépôts. Le bon de dépôt se génère, le portail boutique remonte les ventes, et le relevé prépare la facture de fin de période.',
    points: ['Bon de dépôt signé par les deux parties', 'Portail boutique : ventes déclarées en un clic', 'Relevé, commission et facture préparés'],
    steps: [
      { title: 'Déposer', text: 'Vous scannez les pièces qui partent : le bon de dépôt liste références, prix publics et commission (30 %).' },
      { title: 'Partager le lien', text: 'La boutique reçoit un lien privé. Elle voit ses pièces, avec photo et prix, et rien d’autre.' },
      { title: 'Suivre', text: 'Quand une pièce se vend, la boutique la déclare. Vous le voyez dans Ma journée, avec l’échéance du dépôt.' },
      { title: 'Faire le relevé', text: '5 pièces vendues : 423 € de ventes, 126,90 € de commission, 296,10 € à facturer. La facture est prête.' },
    ],
    shots: [],
    sectionsTitle: 'Le dépôt-vente, enfin en ordre.',
    sections: [
      { title: 'Vos boutiques', text: 'Coordonnées, commission, durée habituelle, préférences de relevé : une fiche par dépositaire.', items: ['Historique des dépôts', 'Chiffre réalisé par boutique'] },
      { title: 'Le bon de dépôt', text: 'Généré depuis les pièces scannées, avec prix publics, commission et échéance, à signer par les deux parties.', items: ['PDF ou impression', 'Avenant si vous complétez le dépôt'] },
      { title: 'Le portail boutique', text: 'Un lien long et secret, sans compte : la boutique déclare une vente ou l’annule. Le lien se retire d’un clic.', items: ['Expire après la clôture du dépôt', 'Seules les pièces du dépôt y figurent'] },
      { title: 'Les échéances', text: 'Fin de dépôt, relevé à demander, pièces à récupérer : rappelés dans Ma journée au bon moment.' },
      { title: 'Le retour', text: 'Au retour, vous scannez ce qui revient : écarts listés, stock à jour, dépôt clôturé.' },
      { title: 'Votre vitrine', text: 'Les boutiques où l’on trouve vos pièces peuvent apparaître sur votre page publique, si vous le souhaitez.' },
    ],
    before: [
      ['Appeler chaque boutique pour savoir ce qui s’est vendu.', 'Les ventes déclarées par la boutique, sur le portail.'],
      ['Un bon de dépôt fait à la main, ou pas du tout.', 'Un bon généré depuis les pièces scannées.'],
      ['Oublier qu’un dépôt arrive à échéance.', 'L’échéance rappelée dans Ma journée.'],
      ['Calculer la commission sur un coin de table.', 'Le relevé et la facture préparés.'],
    ],
    goodToKnow: 'Les conditions d’un dépôt-vente (durée, commission, assurance, responsabilité en cas de vol) se fixent entre vous et la boutique. OrfèSync met vos conditions par écrit dans le bon de dépôt ; il ne remplace pas un contrat relu par un professionnel si vous en avez besoin.',
    guides: ['deposer-en-boutique', 'etiquettes-et-scan'],
    articles: ['depot-vente-bijoux-boutique', 'facture-bijoux-mentions-obligatoires'],
    faq: [
      ['La boutique doit-elle créer un compte ?', 'Non. Elle reçoit un lien privé, valable le temps du dépôt. Vous pouvez le retirer à tout moment.'],
      ['Que voit la boutique sur le portail ?', 'Uniquement les pièces de son dépôt : référence, photo, désignation, prix public et statut. Rien d’autre de votre atelier.'],
      ['Et si la boutique n’utilise pas le portail ?', 'Vous saisissez les ventes vous-même, à partir de son relevé. Le reste fonctionne pareil.'],
    ],
  },
  // ——————————————————————————————————————————— 6
  {
    slug: 'salons-caisse',
    nav: 'Salons & caisse',
    pitch: 'Le lot emporté, une caisse qui marche sans réseau, l’inventaire du retour.',
    eyebrow: 'salons',
    title: 'Un marché de Noël,',
    accent: 'même sans réseau.',
    intro: 'Vous préparez la valise du marché de Noël : 42 pièces scannées au départ. Sur place, le téléphone fait la caisse : scanner, encaisser, envoyer le ticket par e-mail, même sans réseau. Au retour, l’inventaire se fait en scannant, et le salon a son bilan : ventes, frais, ce qui reste.',
    aside: 'hors ligne',
    station: 5,
    moment: 'scan',
    seo: { title: 'Salons et caisse hors ligne pour créateurs de bijoux', description: 'Préparez le lot d’un salon, encaissez au téléphone même sans réseau, envoyez le ticket par e-mail, faites l’inventaire du retour et le bilan du salon.' },
    summary: 'Chaque salon a son lot de pièces, sa caisse et ses frais. La caisse fonctionne hors ligne sur le téléphone ; le paiement par carte passe par votre terminal habituel, OrfèSync note le moyen de paiement.',
    points: ['Lot du salon scanné au départ', 'Caisse au téléphone, même sans réseau', 'Bilan : ventes, frais, inventaire du retour'],
    steps: [
      { title: 'Préparer', text: 'Le salon, sa date, son emplacement payé : vous scannez les 42 pièces qui partent dans la valise.' },
      { title: 'Vendre', text: 'Une cliente choisit des créoles : scan, prix, moyen de paiement (espèces, carte via votre terminal, virement).' },
      { title: 'Envoyer le ticket', text: 'Le ticket part par e-mail dès que le réseau revient, ou s’affiche à l’écran.' },
      { title: 'Rentrer', text: 'Scan du retour, écarts listés, bilan du salon : chiffre, frais, marge, pièces vendues.' },
    ],
    shots: [],
    sectionsTitle: 'Tout le salon dans la poche.',
    sections: [
      { title: 'Le calendrier des salons', text: 'Dates, lieux, frais d’emplacement, notes : le prochain salon apparaît dans Ma journée.' },
      { title: 'Le lot emporté', text: 'Scanné au départ : vous savez exactement ce qui est dans la valise, et sa valeur.' },
      { title: 'Une caisse rapide', text: 'Scan ou recherche, remise éventuelle, moyen de paiement, ticket. Le fond de caisse se compte au début et à la fin.', items: ['Fonctionne sans réseau', 'Ticket par e-mail au retour du réseau'] },
      { title: 'Le terminal de paiement', text: 'Vous gardez votre terminal de carte : OrfèSync note que la vente est payée par carte, sans s’y connecter.' },
      { title: 'L’inventaire du retour', text: 'Ce qui revient est scanné, ce qui manque apparaît : vendu, oublié, ou à chercher.' },
      { title: 'Le bilan', text: 'Ventes, frais, pièces vendues par collection : de quoi décider si l’on y retourne l’an prochain.' },
    ],
    before: [
      ['Un cahier de ventes et une calculette sur la table.', 'Une caisse au téléphone, qui garde tout.'],
      ['Pas de réseau sous le chapiteau, donc rien d’enregistré.', 'Une caisse qui fonctionne hors ligne.'],
      ['Le stock à recompter en rentrant.', 'Un scan du retour, écarts listés.'],
      ['Ne plus savoir si le salon était rentable.', 'Un bilan avec ventes et frais.'],
    ],
    goodToKnow: 'La caisse de salon émet des tickets ; ce n’est pas un logiciel de caisse certifié. Selon votre situation, des obligations peuvent s’appliquer à l’enregistrement des ventes : vérifiez-les avec votre experte-comptable.',
    guides: ['caisse-de-salon', 'etiquettes-et-scan'],
    articles: ['preparer-salon-marche-createurs-bijoux', 'assurance-stock-bijoux'],
    faq: [
      ['Et si mon téléphone n’a plus de batterie ?', 'Les ventes déjà saisies sont enregistrées sur le téléphone. Prévoyez une batterie d’appoint ; une tablette peut aussi servir de caisse.'],
      ['Puis-je vendre une pièce sans étiquette ?', 'Oui, par recherche, ou en saisissant une vente libre que vous rattacherez plus tard.'],
      ['Les ventes de salon comptent-elles dans ma compta ?', 'Oui : elles alimentent le livre des recettes et le chiffre d’affaires du mois.'],
    ],
  },
  // ——————————————————————————————————————————— 7
  {
    slug: 'boutique-en-ligne',
    nav: 'Boutique en ligne',
    pitch: 'WooCommerce, Shopify, Squarespace, Etsy : les ventes en ligne sortent la bonne pièce du stock.',
    eyebrow: 'boutique en ligne',
    title: 'Vendu en ligne,',
    accent: 'sorti du stock.',
    intro: 'Vous vendez aussi sur WooCommerce, Shopify, Squarespace ou Etsy ? Importez l’export de vos commandes : chaque vente sort la bonne pièce de votre stock, compte dans vos recettes et, pour les métaux précieux, s’inscrit au livre de police. Dans l’autre sens, OrfèSync prépare le fichier produits à envoyer à votre boutique, prix et pièces disponibles à jour.',
    aside: 'par fichiers, sans installation',
    station: 10,
    seo: { title: 'Boutique en ligne WooCommerce, Shopify, Squarespace, Etsy : stock et ventes pour créateurs de bijoux', description: 'Importez les commandes de votre boutique en ligne (WooCommerce, Shopify, Squarespace, Etsy) : pièces sorties du stock, recettes, livre de police. Renvoyez un fichier produits à jour. Échanges par fichiers, sans installation.' },
    summary: 'La pièce existe une seule fois : à l’atelier, en dépôt, au salon ou vendue en ligne. Les commandes de votre boutique entrent dans OrfèSync par fichier ; le fichier produits repart vers la boutique avec les prix et les pièces disponibles.',
    points: ['Catalogue repris depuis la boutique, déclinaisons et photos comprises', 'Commandes importées : stock, recettes, livre de police, fiche cliente', 'Fichier produits Squarespace (avec photos), Shopify ou WooCommerce ; liste à reporter pour Etsy'],
    steps: [
      { title: 'Reprendre le catalogue', text: 'L’export produits de votre boutique (ou son adresse, pour Squarespace et Shopify) : modèles, tailles, prix et quantités arrivent dans OrfèSync. Vous complétez le métal et le poids.' },
      { title: 'Importer les commandes', text: 'Chaque semaine, l’export des commandes : le jonc T54 vendu à Lucie M. sort du stock, avec son ticket « en ligne n° 1042 ».' },
      { title: 'Renvoyer le fichier produits', text: 'La bague T52 partie au salon passe « à mettre à jour » : le fichier au format de votre boutique se télécharge, vous l’importez chez elle.' },
      { title: 'Retrouver vos chiffres', text: 'Les ventes en ligne du mois comptent dans vos recettes, à côté du comptoir, des salons et des dépôts.' },
    ],
    shots: [
      { src: '/captures/photos-vide.webp', alt: 'Fiche d’un modèle sur iPhone, sans photo : une grande zone « Photographier le bijou »', caption: 'Un modèle sans photo : on touche, l’appareil photo s’ouvre.', w: 786, h: 1704 },
      { src: '/captures/photos-grille.webp', alt: 'Fiche de la bague « Lices » sur iPhone : la photo principale en grand, trois autres angles, une case pour ajouter', caption: 'Quatre angles, la principale en grand. « Encore une » pour la suivante.', w: 786, h: 1704 },
      { src: '/captures/photos-agrandie.webp', alt: 'Photo 2 sur 4 agrandie : ranger avant ou après, mettre en principale, partager, retirer', caption: 'Glisser d’une photo à l’autre, ranger, choisir la principale.', w: 786, h: 1704 },
    ],
    sectionsTitle: 'Une seule pièce, un seul stock.',
    sections: [
      { title: 'Quatre plateformes', text: 'WooCommerce, Shopify et Squarespace : fichiers produits et commandes. Etsy : commandes importées, et la liste des quantités à reporter sur vos annonces.', items: ['WooCommerce : produits variables et variations, en-têtes en français ou en anglais', 'Une autre plateforme : l’assistant d’import associe vos colonnes'] },
      { title: 'Le catalogue repris', text: 'Les déclinaisons (tour de doigt, longueur) sont reconnues ; la collection se lit dans le titre si elle y est. Une fiche déjà présente est complétée, pas dupliquée. Les photos du produit (jusqu’à 10) arrivent sur la fiche du modèle.', items: ['Depuis l’adresse publique de la boutique', 'Ou depuis son export produits'] },
      { title: 'Les photos prises au téléphone', text: 'Sur la fiche d’un modèle, « Photographier le bijou » ouvre l’appareil photo : face, trois-quarts, dessus, gros plan. Chaque photo est allégée sur le téléphone (WebP, 1 500 px au plus) et rangée sur la fiche ; la première est la principale, les autres se réordonnent d’un geste.', items: ['Squarespace : les photos partent avec les nouveaux produits du fichier', 'Autres boutiques : toutes les photos d’un modèle se partagent ou se téléchargent depuis sa fiche'] },
      { title: 'Les commandes, sans double saisie', text: 'Une ligne par article : la pièce disponible à l’atelier sort du stock, un ticket est créé au nom de l’acheteur, avec le numéro de commande. L’acheteur rejoint vos clients (reconnu par son e-mail s’il y est déjà) et ses achats en ligne s’affichent sur sa fiche.', items: ['Une commande déjà importée n’est jamais comptée deux fois', 'Commandes remboursées ou annulées signalées'] },
      { title: 'Le fichier produits', text: 'Chaque modèle a son interrupteur « En ligne » et son état : à ajouter, à mettre à jour, à jour. Seuls les modèles en ligne partent dans le fichier ; les nouveaux arrivent en brouillon sur la boutique.', items: ['WooCommerce : seuls nom, prix, stock et déclinaisons sont envoyés, vos photos et descriptions restent intactes'] },
      { title: 'Rien à installer', text: 'Les échanges passent par les fichiers que votre boutique sait déjà exporter et importer. OrfèSync n’a pas d’accès à votre compte de boutique.' },
      { title: 'Module facultatif', text: 'Vous ne vendez pas en ligne ? Le module reste masqué. Il s’active dans les réglages et apparaît alors dans le menu Ventes.' },
    ],
    before: [
      ['Le stock tenu deux fois : sur la boutique et dans un carnet.', 'Une seule pièce, vendue une seule fois.'],
      ['Une bague vendue au salon, encore en vente sur le site.', 'Un modèle « à mettre à jour » et son fichier prêt.'],
      ['Recopier les commandes du mois dans un tableur.', 'L’export des commandes importé, tickets créés.'],
      ['Des ventes en ligne absentes des recettes.', 'Le numéro de commande dans le livre des recettes.'],
    ],
    goodToKnow: 'Les formats de fichiers des plateformes peuvent changer ; OrfèSync suit ceux qu’elles publient. Sur WooCommerce, l’export standard des commandes (Statistiques) ne détaille pas les quantités par produit : un export « une ligne par article » est plus précis. L’inscription des ventes à distance au livre de police (identité, adresse de l’acheteur) et la date à retenir sont à faire valider par votre bureau de garantie et votre experte-comptable.',
    guides: ['exporter-ses-donnees', 'livre-de-police'],
    articles: ['vendre-ses-bijoux-en-ligne', 'photographier-ses-bijoux'],
    faq: [
      ['OrfèSync se connecte-t-il à ma boutique ?', 'Non : les échanges passent par des fichiers. Vous exportez les commandes depuis votre boutique, vous importez le fichier produits préparé par OrfèSync. Rien à installer, aucun accès à votre compte.'],
      ['Que se passe-t-il si j’importe deux fois les mêmes commandes ?', 'Rien : une commande déjà importée est reconnue par son numéro et son article, et n’est jamais revendue une seconde fois.'],
      ['Et si une commande est remboursée après l’import ?', 'OrfèSync la signale au prochain import ; vous enregistrez le retour de la pièce. La vente n’est pas modifiée sans vous.'],
      ['Je vends avec WooCommerce : comment exporter mes commandes ?', 'Dans WooCommerce, Statistiques → Commandes → Télécharger : OrfèSync reconnaît ce fichier. Si vous utilisez un export « une ligne par article » (avec référence et quantité), il est reconnu aussi, et il est plus précis.'],
      ['Je vends sur une autre plateforme.', 'L’assistant d’import accepte aussi un tableau à colonnes libres : vous associez les colonnes une fois, il s’en souvient.'],
    ],
  },
  // ——————————————————————————————————————————— 8
  {
    slug: 'livre-de-police',
    nav: 'Livre de police',
    pitch: 'Votre livre de police se remplit tout seul.',
    eyebrow: 'registres',
    title: 'Votre livre de police',
    accent: 'se remplit tout seul.',
    intro: 'Chaque achat, vente, fonte, réception ou livraison de métal précieux y entre automatiquement, au moment où vous le saisissez ailleurs. Les lignes ne se modifient pas : une erreur se corrige par une contre-écriture. Vous exportez le registre en PDF ou en CSV quand on vous le demande.',
    aside: 'non modifiable',
    station: 7,
    moment: 'registry',
    seo: { title: 'Livre de police automatique pour créateurs de bijoux', description: 'Un livre de police tenu automatiquement : achats, ventes, fontes de métaux précieux, lignes non modifiables et chaînées, export PDF et CSV.' },
    summary: 'Le livre de police se tient tout seul, à partir de vos achats, ventes et fontes de métaux précieux. Lignes datées, non modifiables, chaînées par empreinte ; correction par contre-écriture ; export PDF et CSV.',
    points: ['Rempli automatiquement, sans recopier', 'Non modifiable : correction par contre-écriture', 'Export PDF et CSV, conservation longue durée'],
    steps: [
      { title: 'Vous achetez', text: 'L’achat de ce matin à Mme Jeanne R. crée deux lignes : la bague en or, la chaîne et les boucles en argent.' },
      { title: 'Vous fondez', text: 'La fonte n° 12 s’ajoute, avec ses entrées et le lingot obtenu.' },
      { title: 'Vous vendez', text: 'L’alliance facturée hier y est déjà : désignation, métal, poids, acheteur.' },
      { title: 'On vous le demande', text: 'Export PDF ou CSV de la période voulue, avec la vérification de la chaîne des lignes.' },
    ],
    shots: [],
    sectionsTitle: 'Un registre tenu au fil de l’eau.',
    sections: [
      { title: 'Automatique', text: 'Aucune saisie dans le registre lui-même : il se remplit à partir des écrans où vous travaillez déjà.', items: ['Achats à des particuliers et à des professionnels', 'Ventes, fontes, réceptions, livraisons'] },
      { title: 'Non modifiable', text: 'Une ligne écrite ne se change plus. Une erreur se corrige par une contre-écriture datée, qui garde l’historique visible.' },
      { title: 'Chaîné et horodaté', text: 'Chaque ligne porte une empreinte qui dépend de la précédente : une modification se verrait.', items: ['Vérification de la chaîne en un clic'] },
      { title: 'Exportable', text: 'PDF lisible ou CSV, sur la période de votre choix, pour un contrôle ou pour votre archive.' },
      { title: 'Conservé', text: 'Le registre est gardé avec vos données d’atelier, sauvegardé à l’endroit que vous avez choisi, sur la durée nécessaire.' },
      { title: 'Activé selon votre métier', text: 'Le registre s’active si vous travaillez les métaux précieux. En bijouterie fantaisie, il reste masqué.' },
    ],
    before: [
      ['Un registre papier à remplir le soir, de mémoire.', 'Des lignes écrites au moment de l’achat ou de la vente.'],
      ['Des ratures et des blancs.', 'Des contre-écritures datées, un historique propre.'],
      ['Photocopier des pages pour un contrôle.', 'Un export PDF ou CSV de la période demandée.'],
      ['Ne pas savoir si tout y est.', 'Chaque achat, vente et fonte relié à sa ligne.'],
    ],
    goodToKnow: 'Le format du livre de police et les mentions attendues sont fixés par la réglementation et peuvent évoluer. Le format proposé par OrfèSync est à faire valider par votre bureau de garantie : rien dans OrfèSync ne vaut validation officielle.',
    guides: ['livre-de-police', 'acheter-vieux-bijoux'],
    articles: ['livre-de-police-bijoutier', 'poincon-de-maitre-bureau-de-garantie', 'achat-or-particulier-bijoutier'],
    faq: [
      ['Le livre de police d’OrfèSync est-il accepté par l’administration ?', 'Nous ne pouvons pas l’affirmer à la place de l’administration. Le format est conçu pour reprendre les informations habituellement demandées et doit être validé par votre bureau de garantie.'],
      ['Puis-je supprimer une ligne ?', 'Non. Vous corrigez par une contre-écriture : la ligne d’origine et sa correction restent visibles.'],
      ['Puis-je reprendre mon ancien registre ?', 'Vous pouvez saisir un report de départ et garder votre ancien registre papier à côté. Les nouvelles lignes s’ajoutent ensuite toutes seules.'],
    ],
  },
  // ——————————————————————————————————————————— 9
  {
    slug: 'factures-compta',
    nav: 'Factures & compta',
    pitch: 'Devis, factures, avoirs, et le chiffre du mois à déclarer.',
    eyebrow: 'factures & ma compta',
    title: 'Des factures propres,',
    accent: 'un mois bouclé en dix minutes.',
    intro: 'Devis, acomptes, factures et avoirs, numérotés sans trou, envoyés par e-mail. Chaque ligne dit si c’est une vente ou une prestation : en fin de mois, OrfèSync affiche les deux montants à reporter sur votre espace URSSAF. Le livre des recettes, le registre des achats et vos justificatifs se rangent au fil de l’eau.',
    aside: 'ventes et prestations séparées',
    station: 9,
    seo: { title: 'Factures et comptabilité pour créateurs de bijoux', description: 'Devis, factures, avoirs, acomptes ; ventes et prestations séparées ; livre des recettes, registre des achats, chiffre d’affaires du mois à déclarer.' },
    summary: 'Des factures numérotées en continu, envoyées par e-mail, avec ventes et prestations séparées. Ma compta range recettes, achats, relevé bancaire et justificatifs, et prépare le chiffre du mois à déclarer.',
    points: ['Devis, acomptes, factures, avoirs, numérotation continue', 'Ventes et prestations séparées ligne par ligne', 'Livre des recettes, registre des achats, export pour votre comptable'],
    steps: [
      { title: 'Facturer', text: 'L’alliance de Claire D. : acompte à la commande, facture au retrait, avec la matière qu’elle a apportée déduite.' },
      { title: 'Envoyer', text: 'Par e-mail, avec un lien pour voir la facture. Les impayées remontent dans Ma journée.' },
      { title: 'Ranger', text: 'Les achats et leurs justificatifs, le relevé bancaire importé : chaque opération trouve sa place.' },
      { title: 'Déclarer', text: 'En novembre : 2 140 € de ventes, 180 € de prestations. Les deux montants à reporter sur votre espace URSSAF.' },
    ],
    shots: [],
    sectionsTitle: 'La partie administrative, réduite au minimum.',
    sections: [
      { title: 'Devis et factures', text: 'Vos mentions, votre logo, une numérotation continue. Un devis accepté devient une facture en un clic.', items: ['Acomptes et soldes', 'Avoirs liés à la facture d’origine'] },
      { title: 'Ventes et prestations', text: 'Une réparation, une transformation, une mise à taille : des prestations. Une bague : une vente. Chaque ligne porte sa nature.' },
      { title: 'Factures aux boutiques', text: 'Le relevé d’un dépôt devient une facture B2B. OrfèSync se prépare à la facturation électronique entre professionnels.' },
      { title: 'Livre des recettes, registre des achats', text: 'Tenus au fil de vos factures et de vos achats, exportables pour votre comptable.' },
      { title: 'Relevé et justificatifs', text: 'Importez le relevé de votre banque : OrfèSync propose un rapprochement, vous validez. Les justificatifs se rangent avec leur dépense.' },
      { title: 'Le chiffre du mois', text: 'Ventes et prestations du mois ou du trimestre, prêts à reporter. Les taux et seuils sont des paramètres datés, à vérifier.' },
    ],
    before: [
      ['Des factures sous traitement de texte, numérotées à la main.', 'Une numérotation continue, sans trou.'],
      ['Additionner ventes et prestations le soir de la déclaration.', 'Les deux montants calculés, prêts à reporter.'],
      ['Des tickets dans une boîte à chaussures.', 'Les justificatifs rangés avec leur dépense.'],
      ['Ne plus savoir qui n’a pas payé.', 'Les impayées dans Ma journée, avec relance.'],
    ],
    goodToKnow: 'OrfèSync prépare vos montants et vos documents ; il ne remplace pas votre experte-comptable ni les sources officielles. Seuils, taux et calendriers changent : ils sont datés dans l’app et à vérifier.',
    guides: ['faire-une-facture', 'declarer-urssaf'],
    articles: ['facture-bijoux-mentions-obligatoires', 'micro-entrepreneur-createur-bijoux'],
    faq: [
      ['Gérez-vous la TVA ?', 'Oui : franchise en base (mention affichée sur vos factures) ou TVA collectée, selon votre réglage. Le choix du régime vous appartient, avec votre conseil.'],
      ['Puis-je envoyer mes factures depuis OrfèSync ?', 'Oui, par e-mail, avec un lien pour la consulter. Le lien se retire d’un clic.'],
      ['Mon comptable peut-il récupérer mes données ?', 'Oui : export du livre des recettes, du registre des achats et des justificatifs, aux formats courants.'],
    ],
  },
];

/** Les 9 blocs de /fonctionnalites et la sous-navigation, dans l'ordre du menu de l'app. */
export interface FeatureNavItem { slug: string; nav: string; /** Libellé de la sous-navigation (tient sur une ligne à 1280 px). */ short: string; href: string; pitch: string }

const SHORT: Record<string, string> = {
  'achat-vieux-bijoux': 'Achats', fonte: 'Fonte', 'fabrication-prix': 'Fabrication & prix', 'etiquettes-inventaire': 'Étiquettes',
  'confies-portail': 'Confiés', 'salons-caisse': 'Salons', 'boutique-en-ligne': 'En ligne', 'livre-de-police': 'Livre de police', 'factures-compta': 'Factures & compta',
};
const item = (f: FeaturePage): FeatureNavItem => ({ slug: f.slug, nav: f.nav, short: SHORT[f.slug] ?? f.nav, href: `/fonctionnalites/${f.slug}`, pitch: f.pitch });

export const FEATURE_NAV: FeatureNavItem[] = FEATURE_PAGES.map(item);

export const featureBySlug = (slug: string) => FEATURE_PAGES.find((f) => f.slug === slug);

/** Vos données : pas une fonctionnalité de la sous-navigation, mais la page vers laquelle mène le bandeau de clôture. */
export const DATA_PAGE: FeatureNavItem = { slug: 'vos-donnees', nav: 'Vos données', short: 'Vos données', href: '/vos-donnees', pitch: 'Votre Drive, le Cloud OrfèSync ou votre appareil : vous choisissez.' };

/** Fonctionnalité liée à un article des ressources (maillage interne). */
export function featureForArticle(slug: string): FeatureNavItem | undefined {
  // D'abord la page dont c'est l'article principal (1er de la liste), sinon la première qui le cite.
  const f = FEATURE_PAGES.find((p) => p.articles[0] === slug) ?? FEATURE_PAGES.find((p) => p.articles.includes(slug));
  return f && item(f);
}
