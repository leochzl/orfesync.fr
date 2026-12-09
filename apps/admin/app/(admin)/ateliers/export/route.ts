import { type NextRequest } from 'next/server';
import { schema } from '@orfesync/db-server';
import { db, requireAdmin } from '@/server/auth';
import { listAccounts } from '@/server/data';
import { filterAccounts } from '@/lib/filters';
import { PLAN, STATE, WORKSHOP } from '@/lib/account';

export const dynamic = 'force-dynamic';

const cell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? '' : String(v);
  // Neutralise les formules (injection CSV) et échappe les guillemets.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Export CSV de la liste filtrée (comptes et abonnements uniquement). Tracé au journal. */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  const d = db();
  const statut = req.nextUrl.searchParams.get('statut') ?? 'tous';
  const q = req.nextUrl.searchParams.get('q') ?? '';
  const rows = filterAccounts(await listAccounts(d), statut, q);
  const head = ['Nom', 'E-mail', 'Atelier', 'Type d’atelier', 'Statut', 'Formule', 'Fin d’essai', 'Fin de période', 'Inscription', 'Dernière activité', 'Appareils', 'Sauvegarde'];
  const lines = rows.map((r) => [r.name, r.email, r.workshopName ?? '', r.workshopType ? WORKSHOP[r.workshopType] ?? r.workshopType : '', STATE[r.state].label, r.plan ? PLAN[r.plan] ?? r.plan : '', r.trialEnd, r.periodEnd, r.createdAt, r.lastSeen, r.devices, r.backupMode ?? ''].map(cell).join(';'));
  await d.insert(schema.adminAudit).values({ id: crypto.randomUUID(), adminId: admin.id, action: 'account.export_csv', targetUserId: null, payload: { statut, q, rows: rows.length } });
  const csv = '﻿' + [head.map(cell).join(';'), ...lines].join('\r\n');
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="ateliers-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } });
}
