'use client';
import { Command } from 'cmdk';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Dialog as D } from 'radix-ui';
import { BookLock, BookOpen, ClipboardList, FilePlus2, Flame, Gem, Globe, Hammer, Landmark, LifeBuoy, MessageCircle, Package, PackagePlus, Printer, Receipt, ScanLine, Settings, Shapes, ShoppingBag, Store, Sun, Tent, User, Users, Wallet, ShoppingCart, Truck, PanelsTopLeft } from 'lucide-react';
import { matches } from '@/components/ui/search-input';
import { SETTINGS_ITEMS, settingsHref } from '@/features/settings/sections';
import { searchArticles } from '@orfesync/help';
import { useContact } from '@/features/help/support-store';
import { articleHref } from '@/features/help/article-view';
import { hiddenModules, isHiddenPath } from '@/lib/domain/workshop';
import { useTable, useWorkshop } from '@/lib/hooks';
import { useAccount } from '@/lib/account';
import { money } from '@/lib/utils';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Actions fréquentes (docs/13_ERGONOMIE.md §0.5) : visibles d'office à l'ouverture de ⌘K, puis filtrées par mots-clés.
 * [libellé, adresse, icône, mots-clés en plus]
 */
const ACTIONS: [string, string, typeof Users, string][] = [
  ['Vendre (caisse)', '/salons/caisse', Wallet, 'encaisser ticket vente comptoir sumup carte'],
  ['Nouvelle facture ou devis', '/factures/fiche?nouveau=1', FilePlus2, 'creer facture devis acompte'],
  ['Nouvelle commande', '/commandes/fiche?nouveau=1', ClipboardList, 'creer commande sur mesure'],
  ['Lancer un lot de fabrication', '/fabrication/lot', PackagePlus, 'nouvelle piece creer pieces fabriquer lot'],
  ['Nouveau dépôt en boutique', '/confies/depot?nouveau=1', Store, 'creer depot confie boutique'],
  ['Acheter de la matière', '/achats/nouveau?type=fournisseur', ShoppingBag, 'achat fournisseur metal apprets'],
  ['Racheter à un particulier', '/achats/nouveau?type=particulier', ShoppingBag, 'rachat vieil or bijoux particulier'],
  ['Nouvelle dépense', '/compta?onglet=depenses&nouveau=1', Wallet, 'depense ticket justificatif frais'],
  ['Importer le relevé bancaire', '/compta?onglet=releve', Landmark, 'releve banque rapprochement csv ofx'],
  ['Déclarer à l’URSSAF', '/compta?onglet=urssaf', Wallet, 'urssaf cotisations declaration chiffre d affaires'],
  ['Scanner une pièce', '/scanner', ScanLine, 'qr code etiquette camera'],
  ['Faire l’inventaire', '/scanner?mode=inventaire', ScanLine, 'inventaire compter stock'],
  ['Imprimer des étiquettes', '/pieces/etiquettes', Printer, 'etiquettes qr imprimer planche'],
  ['Exporter le livre de police', '/registres?onglet=police', BookLock, 'livre de police pdf csv imprimer controle'],
  ['Factures en retard', '/factures?onglet=retard', Receipt, 'impayes relancer retard paiement'],
  ['Clients qui me doivent', '/clients?filtre=du', Users, 'du impaye reste a payer clientes'],
  ['Commandes en retard', '/commandes?onglet=retard', ClipboardList, 'retard commandes'],
  ['Commandes prêtes à livrer', '/commandes?onglet=pretes', ClipboardList, 'pretes livrer'],
  ['Matières à racheter', '/matieres?filtre=racheter', Gem, 'seuil reapprovisionner stock bas'],
  ['Pièces manquantes', '/pieces?statut=missing', Package, 'manquantes perdues inventaire'],
  ['Étiquettes à imprimer (liste)', '/pieces?statut=etiquettes', Printer, 'etiquettes a faire prix change'],
  ['Commandes du site à expédier', '/site/commandes', PanelsTopLeft, 'site boutique expedier colis envoi suivi'],
];

const PAGES: [string, string, typeof Users][] = [
  ['Ma journée', '/aujourdhui', Sun],
  ['Matières', '/matieres', Gem],
  ['Achats & récupérations', '/achats', ShoppingBag],
  ['Fontes', '/fontes', Flame],
  ['Fabrication', '/fabrication', Hammer],
  ['Modèles', '/modeles', Shapes],
  ['Catégories & collections (rangement des modèles, menu du site)', '/modeles/categories', Shapes],
  ['Pièces & stock', '/pieces', Package],
  ['Scanner', '/scanner', ScanLine],
  ['Sur mesure (commandes clientes)', '/commandes', ClipboardList],
  ['Fournisseurs', '/fournisseurs', Truck],
  ['Clients', '/clients', Users],
  ['Confiés (dépôts en boutique)', '/confies', Store],
  ['Salons', '/salons', Tent],
  ['Boutique en ligne (Squarespace, Shopify, WooCommerce, Etsy)', '/boutique', ShoppingCart],
  ['Mon site (site & boutique OrfèSync)', '/site', PanelsTopLeft],
  ['Produits du site (catalogue en ligne)', '/site/produits', PanelsTopLeft],
  ['Pages & photos du site (accueil, à propos, contact)', '/site/contenu', PanelsTopLeft],
  ['Réglages du site (paiement, livraison, mentions légales, domaine)', '/site/reglages', PanelsTopLeft],
  ['Factures, devis, avoirs', '/factures', Receipt],
  ['Registres (livre de police)', '/registres', BookLock],
  ['Ma compta', '/compta', Wallet],
  ['Ma vitrine', '/vitrine', Globe],
  ['Réglages', '/reglages', Settings],
  ['Aide & contact', '/aide', LifeBuoy],
];

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const workshop = useWorkshop();
  const hidden = useMemo(() => hiddenModules(workshop), [workshop]);
  const pieces = useTable('pieces');
  const clients = useTable('clients');
  const models = useTable('models');
  const invoices = useTable('invoices');
  const showContact = useContact((x) => x.show);
  const [q, setQ] = useState('');
  const go = (href: string) => {
    onOpenChange(false);
    setQ('');
    router.push(href);
  };
  const nq = norm(q.trim());
  const match = (s: string) => matches(s, q);
  /** Module masqué (Réglages › Mes modules) : l'adresse sans `?` ni `#` comme dans le menu. */
  const siteOffer = useAccount((s) => s.entitlement?.offer === 'site');
  const off = (href: string) => (href.split(/[?#]/)[0] !== '/salons/caisse' && isHiddenPath(href.split(/[?#]/)[0]!, hidden)) || (href.split(/[?#]/)[0]!.startsWith('/site') && !siteOffer);
  const consignments = useTable('consignments');
  const pieceRes = useMemo(() => (nq ? pieces.filter((p) => !p.deletedAt && (norm(p.ref).includes(nq) || norm(p.label).includes(nq))).slice(0, 8) : []), [pieces, nq]);
  const clientRes = useMemo(() => (nq ? clients.filter((c) => !c.deletedAt && match(`${c.firstName ?? ''} ${c.name} ${c.email ?? ''}`)).slice(0, 6) : []), [clients, nq]);
  const modelRes = useMemo(() => (nq ? models.filter((m) => !m.deletedAt && match(m.name)).slice(0, 5) : []), [models, nq]);
  // Factures : par numéro ou par nom du client (« facture durand »).
  const invRes = useMemo(() => (nq ? invoices.filter((i) => !i.deletedAt && i.number && matches(`${i.number} ${i.clientSnapshot?.name ?? ''}`, q)).sort((a, b) => (b.issuedAt ?? '').localeCompare(a.issuedAt ?? '')).slice(0, 5) : []), [invoices, nq]); // eslint-disable-line react-hooks/exhaustive-deps
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, [c.firstName, c.name].filter(Boolean).join(' ')])), [clients]);
  const depRes = useMemo(() => (nq && !hidden.has('confies') ? consignments.filter((c) => !c.deletedAt && matches(`${c.number} ${clientName.get(c.shopId) ?? ''} depot`, q)).slice(0, 4) : []), [consignments, clientName, nq, hidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const actionRes = ACTIONS.filter(([l, h, , k]) => !off(h) && match(`${l} ${k}`)).slice(0, nq ? 5 : 8);
  const settingsRes = nq ? SETTINGS_ITEMS.filter((i) => match(`reglages parametres ${i.label} ${i.keywords}`)).slice(0, 4) : [];
  const helpRes = useMemo(() => (nq.length > 2 ? searchArticles(q, 4) : []), [q, nq]);

  const item = 'flex cursor-pointer items-center gap-3 px-3 py-2 text-sm aria-selected:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground';
  const group = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground';
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px]" />
        <D.Content className="fixed left-1/2 top-[max(0.75rem,env(safe-area-inset-top))] z-50 w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden border bg-surface shadow-pop sm:top-[15vh]">
          <D.Title className="sr-only">Recherche</D.Title>
          <D.Description className="sr-only">Rechercher une pièce, un client, un modèle, une facture ou une action</D.Description>
          <Command shouldFilter={false} loop>
            <Command.Input value={q} onValueChange={setQ} placeholder="Pièce, client, facture, action, réglage…" className="h-13 w-full border-b bg-transparent px-4 text-[15px] outline-none placeholder:text-muted-foreground" />
            <Command.List className="max-h-[45dvh] overflow-y-auto overscroll-contain p-2 sm:max-h-[60vh]">
              <Command.Empty className="py-8 text-center text-sm text-muted-foreground">Aucun résultat.</Command.Empty>
              {pieceRes.length > 0 && (
                <Command.Group heading="Pièces" className={group}>
                  {pieceRes.map((p) => (
                    <Command.Item key={p.id} value={`p-${p.id}`} onSelect={() => go(`/pieces/fiche?id=${p.id}`)} className={item}>
                      <Package />
                      <span className="font-mono text-xs">{p.ref}</span>
                      <span className="flex-1 truncate">{p.label}</span>
                      <span className="text-xs text-muted-foreground">{money(p.pricePublicCents)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {clientRes.length > 0 && (
                <Command.Group heading="Clients" className={group}>
                  {clientRes.map((c) => (
                    <Command.Item key={c.id} value={`c-${c.id}`} onSelect={() => go(`/clients/fiche?id=${c.id}`)} className={item}>
                      {c.kind === 'b2b' ? <Store /> : <User />}
                      <span className="flex-1">{[c.firstName, c.name].filter(Boolean).join(' ')}</span>
                      <span className="text-xs text-muted-foreground">{c.kind === 'b2b' ? 'Boutique / pro' : 'Particulier'}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {modelRes.length > 0 && (
                <Command.Group heading="Modèles" className={group}>
                  {modelRes.map((m) => (
                    <Command.Item key={m.id} value={`m-${m.id}`} onSelect={() => go(`/modeles/fiche?id=${m.id}`)} className={item}>
                      <Shapes /> {m.name}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {depRes.length > 0 && (
                <Command.Group heading="Dépôts" className={group}>
                  {depRes.map((c) => (
                    <Command.Item key={c.id} value={`d-${c.id}`} onSelect={() => go(`/confies/depot?id=${c.id}`)} className={item}>
                      <Store /> <span className="font-mono text-xs">{c.number}</span> <span className="flex-1 truncate">{clientName.get(c.shopId)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {invRes.length > 0 && (
                <Command.Group heading="Factures" className={group}>
                  {invRes.map((i) => (
                    <Command.Item key={i.id} value={`i-${i.id}`} onSelect={() => go(`/factures/fiche?id=${i.id}`)} className={item}>
                      <Receipt /> <span className="font-mono text-xs">{i.number}</span> <span className="flex-1 truncate">{i.clientSnapshot?.name}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {helpRes.length > 0 && (
                <Command.Group heading="Guides" className={group}>
                  {helpRes.map((a) => (
                    <Command.Item key={a.slug} value={`h-${a.slug}`} onSelect={() => go(articleHref(a.slug))} className={item}>
                      <BookOpen /> {a.title}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {actionRes.length > 0 && (
                <Command.Group heading="Actions" className={group}>
                  {actionRes.map(([label, href, I]) => (
                    <Command.Item key={href} value={`a-${href}`} onSelect={() => go(href)} className={item}>
                      <I /> {label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {settingsRes.length > 0 && (
                <Command.Group heading="Réglages" className={group}>
                  {settingsRes.map((i) => (
                    <Command.Item key={i.id} value={`s-${i.id}`} onSelect={() => go(settingsHref(i.id))} className={item}>
                      <i.icon /> <span className="flex-1">Réglages › {i.label}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Aller à" className={group}>
                {PAGES.filter(([l, h]) => match(l) && !off(h)).map(([label, href, I]) => (
                  <Command.Item key={label} value={label} onSelect={() => go(href)} className={item}>
                    <I /> {label}
                  </Command.Item>
                ))}
                {(match('ecrire a l equipe') || match('support') || match('contact') || match('probleme')) && (
                  <Command.Item value="contact" onSelect={() => { onOpenChange(false); setQ(''); showContact(); }} className={item}>
                    <MessageCircle /> Écrire à l’équipe (problème, question, idée)
                  </Command.Item>
                )}
              </Command.Group>
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
