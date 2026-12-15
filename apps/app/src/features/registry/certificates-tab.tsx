'use client';
import { useMemo, useState } from 'react';
import { Award, Download } from 'lucide-react';
import { formatGrams } from '@orfesync/metals';
import { useTable } from '@/lib/hooks';
import { Card, CardHeader, EmptyState } from '@/components/ui/card';
import { MetalBadge, StatusPill } from '@/components/metal';
import { fmtDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { downloadCertificate } from '@/features/certificates/certificate-dialog';
import { CertificateMailButton } from '@/features/certificates/certificate-mail';
import { SearchInput, matches } from '@/components/ui/search-input';
import { METAL_LABEL } from '@orfesync/metals';

/** Certificats d'authenticité émis (lecture seule ; l'émission se fait depuis la fiche pièce ou la facture). */
export function CertificatesTab() {
  const certificates = useTable('certificates');
  const rows = useMemo(() => [...certificates].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)), [certificates]);
  const [q, setQ] = useState('');
  const shown = useMemo(() => (q.trim() ? rows.filter((c) => matches(`${c.number} ${c.content.ref} ${c.content.label} ${c.content.metal ? METAL_LABEL[c.content.metal] : ''} ${c.content.recycled ? 'recyclee' : ''}`, q)) : rows), [rows, q]);
  return (
    <Card>
      <CardHeader title="Certificats d’authenticité" icon={<Award />} description="Figés à l’émission. Ils s’émettent depuis la fiche d’une pièce (bouton Certificat) ou d’une ligne de facture." />
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3 text-[12.5px] sm:px-5 text-muted-foreground">
          <span>{shown.length} certificat{shown.length > 1 ? 's' : ''}{q.trim() ? ` sur ${rows.length}` : ''}</span>
          <SearchInput value={q} onChange={setQ} placeholder="N°, réf. ou nom de la pièce…" className="w-full sm:ml-auto sm:w-64" />
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState icon={<Award />} title="Aucun certificat" description="Un certificat d’authenticité accompagne une pièce vendue : émettez-le depuis la fiche de la pièce (bouton Certificat) ou depuis la facture." />
      ) : shown.length === 0 ? (
        <EmptyState title="Aucun résultat" action={<Button size="sm" variant="outline" onClick={() => setQ('')}>Effacer la recherche</Button>} />
      ) : (
        <>
        {/* Téléphone : lignes compactes */}
        <ul className="divide-y border-t md:hidden">
          {shown.map((c) => (
            <li key={c.id} className="flex items-start gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.content.label}</p>
                <p className="truncate text-[12.5px] text-muted-foreground"><span className="font-mono">{c.number}</span> · {fmtDate(c.issuedAt, 'dd/MM/yyyy')} · <span className="font-mono">{c.content.ref}</span></p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <MetalBadge metal={c.content.metal} fineness={c.content.fineness} />
                  {c.content.weightMg ? <span className="font-mono text-[12px] tabular-nums text-muted-foreground">{formatGrams(c.content.weightMg)}</span> : null}
                  {c.content.recycled && <StatusPill tone="success">Matière recyclée</StatusPill>}
                </div>
              </div>
              <div className="-my-1 -mr-2 flex shrink-0 gap-0.5"><Button size="icon-sm" variant="ghost" aria-label="Télécharger" onClick={() => downloadCertificate(c)}><Download /></Button><CertificateMailButton c={c} /></div>
            </li>
          ))}
        </ul>
        {/* iPad et ordinateur : tableau */}
        <div className="hidden overflow-x-auto border-t md:block">
          <table className="w-full min-w-[600px] text-[13.5px]">
            <thead className="border-b text-left text-[12px] text-muted-foreground">
              <tr><th className="px-5 py-2 font-medium">N°</th><th className="px-3 py-2 font-medium">Émis le</th><th className="px-3 py-2 font-medium">Pièce</th><th className="px-3 py-2 font-medium">Métal</th><th className="px-3 py-2 text-right font-medium">Poids</th><th className="px-3 py-2 font-medium">Origine</th><th className="px-5 py-2"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-2.5 font-mono text-[12.5px]">{c.number}</td>
                  <td className="px-3 py-2.5">{fmtDate(c.issuedAt, 'dd/MM/yyyy')}</td>
                  <td className="px-3 py-2.5"><span className="font-mono text-[12.5px]">{c.content.ref}</span> {c.content.label}</td>
                  <td className="px-3 py-2.5"><MetalBadge metal={c.content.metal} fineness={c.content.fineness} /></td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{c.content.weightMg ? formatGrams(c.content.weightMg) : '—'}</td>
                  <td className="px-3 py-2.5">{c.content.recycled ? <StatusPill tone="success">Matière recyclée</StatusPill> : '—'}</td>
                  <td className="px-5 py-1.5"><div className="flex justify-end gap-1"><Button size="icon-sm" variant="ghost" aria-label="Télécharger" onClick={() => downloadCertificate(c)}><Download /></Button><CertificateMailButton c={c} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </Card>
  );
}
