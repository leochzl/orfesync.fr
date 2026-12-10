import Link from 'next/link';
import { Gift } from 'lucide-react';
import { listReferralCodes, REFERRAL } from '@orfesync/db-server';
import { db, requireAdmin } from '@/server/auth';
import { Badge, Card, EmptyState, FilterTabs, PageHeader, Stat } from '@/components/ui/card';
import { fmtDate } from '@/lib/utils';

export const metadata = { title: 'Parrainage' };

/** Codes de parrainage et leurs résultats (docs/9_PROPAGATION.md §5). Un code se personnalise depuis la fiche atelier. */
export default async function Referrals({ searchParams }: { searchParams: Promise<{ filtre?: string }> }) {
  await requireAdmin();
  const { filtre = 'tous' } = await searchParams;
  const rows = await listReferralCodes(db());
  const shown = filtre === 'ambassadrices' ? rows.filter((r) => r.ambassador) : filtre === 'actifs' ? rows.filter((r) => r.signups > 0) : rows;
  const total = rows.reduce((t, r) => ({ signups: t.signups + r.signups, subscribers: t.subscribers + r.subscribers, months: t.months + r.months }), { signups: 0, subscribers: 0, months: 0 });
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader
        title="Parrainage"
        description={`Chaque atelier a un code (créé à la première utilisation). Filleul : +${REFERRAL.referredBonusDays} j d’essai ; parrain : 1 mois offert à l’abonnement du filleul, ${REFERRAL.yearlyCap} par an au plus. Pour une ambassadrice, personnalisez le code depuis sa fiche.`}
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="Inscriptions parrainées" value={total.signups} icon={<Gift />} />
        <Stat label="Filleuls abonnés" value={total.subscribers} />
        <Stat label="Mois offerts" value={total.months} />
      </div>
      <Card>
        <div className="px-4 pt-3">
          <FilterTabs active={filtre} items={[
            { key: 'tous', label: 'Tous les codes', href: '/parrainage', count: rows.length },
            { key: 'ambassadrices', label: 'Ambassadrices', href: '/parrainage?filtre=ambassadrices', count: rows.filter((r) => r.ambassador).length },
            { key: 'actifs', label: 'Avec inscrits', href: '/parrainage?filtre=actifs', count: rows.filter((r) => r.signups > 0).length },
          ]} />
        </div>
        {shown.length === 0 ? <EmptyState icon={<Gift />} title="Aucun code ici" description="Les codes apparaissent quand un atelier ouvre Réglages › Parrainage ou envoie son premier e-mail." /> : (
          <div className="overflow-x-auto border-t">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="border-b text-left text-[12px] text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">Code</th>
                  <th className="px-3 py-2.5 font-medium">Atelier</th>
                  <th className="px-3 py-2.5 text-right font-medium">Inscrits</th>
                  <th className="px-3 py-2.5 text-right font-medium">Abonnés</th>
                  <th className="px-3 py-2.5 text-right font-medium">Mois gagnés</th>
                  <th className="px-5 py-2.5 text-right font-medium">Créé le</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((r) => (
                  <tr key={r.userId}>
                    <td className="px-5 py-3"><span className="font-mono">{r.code}</span> {r.ambassador && <Badge tone="info">ambassadrice</Badge>}{r.label && <p className="text-[12px] text-muted-foreground">{r.label}</p>}</td>
                    <td className="px-3 py-3"><Link href={`/ateliers/${r.userId}`} className="hover:underline">{r.name ?? 'Compte supprimé'}</Link>{r.email && <p className="text-[12px] text-muted-foreground">{r.email}</p>}</td>
                    <td className="px-3 py-3 text-right font-mono">{r.signups}</td>
                    <td className="px-3 py-3 text-right font-mono">{r.subscribers}</td>
                    <td className="px-3 py-3 text-right font-mono">{r.months}</td>
                    <td className="px-5 py-3 text-right text-muted-foreground">{fmtDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
