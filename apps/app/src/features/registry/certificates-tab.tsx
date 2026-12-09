'use client';
import { useMemo } from 'react';
import { Award } from 'lucide-react';
import { formatGrams } from '@orfesync/metals';
import { useTable } from '@/lib/hooks';
import { Card, CardHeader, EmptyState } from '@/components/ui/card';
import { MetalBadge, StatusPill } from '@/components/metal';
import { fmtDate } from '@/lib/utils';

/** Certificats d'authenticité émis (lecture seule ; l'émission se fait depuis la fiche pièce). */
export function CertificatesTab() {
  const certificates = useTable('certificates');
  const rows = useMemo(() => [...certificates].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)), [certificates]);
  return (
    <Card>
      <CardHeader title="Certificats d’authenticité" icon={<Award />} description="Figés à l’émission. Ils s’émettent depuis la fiche d’une pièce." />
      {rows.length === 0 ? (
        <EmptyState icon={<Award />} title="Aucun certificat" description="Les certificats émis apparaîtront ici." />
      ) : (
        <div className="overflow-x-auto border-t">
          <table className="w-full min-w-[600px] text-[13.5px]">
            <thead className="border-b text-left text-[12px] text-muted-foreground">
              <tr><th className="px-5 py-2 font-medium">N°</th><th className="px-3 py-2 font-medium">Émis le</th><th className="px-3 py-2 font-medium">Pièce</th><th className="px-3 py-2 font-medium">Métal</th><th className="px-3 py-2 text-right font-medium">Poids</th><th className="px-5 py-2 font-medium">Origine</th></tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-2.5 font-mono text-[12.5px]">{c.number}</td>
                  <td className="px-3 py-2.5">{fmtDate(c.issuedAt, 'dd/MM/yyyy')}</td>
                  <td className="px-3 py-2.5"><span className="font-mono text-[12.5px]">{c.content.ref}</span> {c.content.label}</td>
                  <td className="px-3 py-2.5"><MetalBadge metal={c.content.metal} fineness={c.content.fineness} /></td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{c.content.weightMg ? formatGrams(c.content.weightMg) : '—'}</td>
                  <td className="px-5 py-2.5">{c.content.recycled ? <StatusPill tone="success">Matière recyclée</StatusPill> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
