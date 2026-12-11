'use client';
import { Command } from 'cmdk';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Dialog as D } from 'radix-ui';
import {
  BookLock, BookOpen, ClipboardList, Flame, Gem, Globe, Hammer, LifeBuoy, MessageCircle, Package, Receipt, ScanLine, Settings,
  Shapes, ShoppingBag, Store, Sun, Tent, User, Users, Wallet, ShoppingCart } from 'lucide-react';
import { searchArticles } from '@orfesync/help';
import { useContact } from '@/features/help/support-store';
import { articleHref } from '@/features/help/article-view';
import { hiddenModules, isHiddenPath } from '@/lib/domain/workshop';
import { useTable, useWorkshop } from '@/lib/hooks';
import { money } from '@/lib/utils';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const PAGES: [string, string, typeof Users][] = [
  ['Ma journée', '/aujourdhui', Sun],
  ['Matières', '/matieres', Gem],
  ['Achats & récupérations', '/achats', ShoppingBag],
  ['Acheter à un particulier', '/achats/nouveau?type=particulier', ShoppingBag],
  ['Fontes', '/fontes', Flame],
  ['Fabrication', '/fabrication', Hammer],
  ['Modèles', '/modeles', Shapes],
  ['Pièces & stock', '/pieces', Package],
  ['Imprimer des étiquettes', '/pieces/etiquettes', Package],
  ['Scanner', '/scanner', ScanLine],
  ['Inventaire (scanner)', '/scanner?mode=inventaire', ScanLine],
  ['Commandes', '/commandes', ClipboardList],
  ['Clients', '/clients', Users],
  ['Confiés (dépôts en boutique)', '/confies', Store],
  ['Salons', '/salons', Tent],
  ['Boutique en ligne (Squarespace, Shopify, Etsy)', '/boutique', ShoppingCart],
  ['Factures, devis, avoirs', '/factures', Receipt],
  ['Registres (livre de police)', '/registres', BookLock],
  ['Ma compta', '/compta', Wallet],
  ['Ma vitrine', '/vitrine', Globe],
  ['Réglages', '/reglages', Settings],
  ['Réglages › Mes prix', '/reglages?onglet=prix', Settings],
  ['Réglages › Sauvegarde et stockage', '/reglages?onglet=stockage', Settings],
  ['Réglages › Abonnement', '/reglages?onglet=abonnement', Settings],
  ['Aide & contact', '/aide', LifeBuoy],
];

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const workshop = useWorkshop();
  const hidden = hiddenModules(workshop);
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
  const match = (s: string) => !nq || norm(s).includes(nq);
  const pieceRes = useMemo(() => (nq ? pieces.filter((p) => !p.deletedAt && (norm(p.ref).includes(nq) || norm(p.label).includes(nq))).slice(0, 8) : []), [pieces, nq]);
  const clientRes = useMemo(() => (nq ? clients.filter((c) => !c.deletedAt && match(`${c.firstName ?? ''} ${c.name} ${c.email ?? ''}`)).slice(0, 6) : []), [clients, nq]);
  const modelRes = useMemo(() => (nq ? models.filter((m) => !m.deletedAt && match(m.name)).slice(0, 5) : []), [models, nq]);
  const invRes = useMemo(() => (nq ? invoices.filter((i) => !i.deletedAt && i.number && norm(i.number).includes(nq)).slice(0, 5) : []), [invoices, nq]);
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
            <Command.Input value={q} onValueChange={setQ} placeholder="Référence de pièce, client, facture…" className="h-13 w-full border-b bg-transparent px-4 text-[15px] outline-none placeholder:text-muted-foreground" />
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
              <Command.Group heading="Aller à" className={group}>
                {PAGES.filter(([l, h]) => match(l) && !isHiddenPath(h, hidden)).map(([label, href, I]) => (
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
