import Link from 'next/link';
import { ExternalLink, Globe } from 'lucide-react';
import { db } from '@/server/auth';
import { listPublications } from '@/server/data';
import { setPublicationRevoked } from '@/server/actions';
import { ActionButton } from '@/components/action-button';
import { Badge, Card, EmptyState, FilterTabs, PageHeader } from '@/components/ui/card';
import { fmtDate, fmtRelative } from '@/lib/utils';
import { kindLabel, PUBLICATION_KINDS, PUBLICATION_STATUS, publicationStatus, publicationTitle, publicUrl } from '@/lib/publications';

export const metadata = { title: 'Publications' };

const STATUS_TABS = [
  { key: 'tous', label: 'Tous les états' },
  { key: 'online', label: 'En ligne' },
  { key: 'revoked', label: 'Hors ligne' },
  { key: 'expired', label: 'Expirées' },
] as const;

export default async function Publications({ searchParams }: { searchParams: Promise<{ type?: string; statut?: string }> }) {
  const { type = 'tous', statut = 'tous' } = await searchParams;
  const rows = await listPublications(db());
  const withStatus = rows.map((r) => ({ ...r, status: publicationStatus(r) }));
  const ofType = type === 'tous' ? withStatus : withStatus.filter((r) => r.kind === type);
  const shown = statut === 'tous' ? ofType : ofType.filter((r) => r.status === statut);
  const href = (t: string, s: string) => `/publications?type=${t}&statut=${s}`;
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Publications" description="Ce que les ateliers publient eux-mêmes : vitrines, portails de dépôt pour les boutiques, factures envoyées. Mise hors ligne en un clic (modération)." />
      <Card>
        <div className="space-y-1 px-4 pt-3">
          <FilterTabs active={type} items={[
            { key: 'tous', label: 'Tous les types', href: href('tous', statut), count: withStatus.length },
            ...PUBLICATION_KINDS.map((k) => ({ key: k.key, label: k.plural, href: href(k.key, statut), count: withStatus.filter((r) => r.kind === k.key).length })),
          ]} />
          <FilterTabs active={statut} items={STATUS_TABS.map((s) => ({ key: s.key, label: s.label, href: href(type, s.key), count: s.key === 'tous' ? ofType.length : ofType.filter((r) => r.status === s.key).length }))} />
        </div>
        {shown.length === 0 ? <EmptyState icon={<Globe />} title="Aucune publication ici" /> : (
          <ul className="divide-y border-t">
            {shown.map((p) => {
              const st = PUBLICATION_STATUS[p.status];
              const url = publicUrl(p);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5 text-[13.5px]">
                  <div className="min-w-64 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge>{kindLabel(p.kind)}</Badge>
                      <span className="font-medium">{publicationTitle(p)}</span>
                      {url && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[12px] text-primary-strong hover:underline">/a/{p.slug} <ExternalLink className="size-3" /></a>}
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                      <Link href={`/ateliers/${p.userId}`} className="hover:underline">{p.name ?? 'Compte supprimé'}</Link>
                      {p.email && ` · ${p.email}`} · mise à jour {fmtRelative(p.updatedAt)}
                      {p.expiresAt && ` · ${p.status === 'expired' ? 'expirée le' : 'expire le'} ${fmtDate(p.expiresAt)}`}
                      {p.kind === 'consignment_portal' && ` · ${Number(p.events)} événement${Number(p.events) > 1 ? 's' : ''} du portail`}
                    </p>
                  </div>
                  <Badge tone={st.tone} dot>{st.label}</Badge>
                  {p.status !== 'expired' && (
                    <ActionButton
                      action={setPublicationRevoked.bind(null, p.id, p.status === 'online')}
                      label={p.status === 'online' ? 'Mettre hors ligne' : 'Remettre en ligne'}
                      confirm={p.status === 'online' ? { title: 'Mettre cette publication hors ligne ?', description: 'Modération : le lien ne fonctionne plus pour le public. L’atelier pourra la republier depuis l’app.' } : undefined}
                      success="Publication mise à jour"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
