import { desc } from 'drizzle-orm';
import { Megaphone, PartyPopper, AlertTriangle, Trash2, Power } from 'lucide-react';
import { schema } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { deleteAnnouncement, toggleAnnouncement } from '@/server/actions';
import { ActionButton } from '@/components/action-button';
import { AnnouncementDialog } from '@/components/forms';
import { AUDIENCE_LABEL } from '@/lib/account';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui/card';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';

export const metadata = { title: 'Annonces' };

const TONE = {
  info: { box: 'border-brand-200 bg-brand-50', icon: Megaphone, color: 'text-brand-600' },
  success: { box: 'border-success/30 bg-success-soft', icon: PartyPopper, color: 'text-success' },
  warning: { box: 'border-warning/40 bg-warning-soft', icon: AlertTriangle, color: 'text-warning' },
} as const;
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export default async function Announcements() {
  const rows = await db().select().from(schema.announcement).orderBy(desc(schema.announcement.createdAt));
  const now = new Date();
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Annonces" description="Bandeaux affichés en haut de l’app (nouveautés, maintenance, rappel). Chaque atelier peut les fermer." actions={<AnnouncementDialog />} />
      {rows.length === 0 ? (
        <Card className="max-w-[1000px]"><EmptyState icon={<Megaphone />} title="Aucune annonce" description="Publiez une nouveauté ou prévenez d’une maintenance : le bandeau apparaît à la prochaine ouverture de l’app." action={<AnnouncementDialog />} /></Card>
      ) : (
        <div className="max-w-[1000px] space-y-3">
          {rows.map((a) => {
            const t = TONE[a.tone as keyof typeof TONE] ?? TONE.info;
            const live = a.active && (!a.startsAt || a.startsAt <= now) && (!a.endsAt || a.endsAt > now);
            const scheduled = a.active && a.startsAt && a.startsAt > now;
            return (
              <Card key={a.id} className={cn(!a.active && 'opacity-70')}>
                <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
                  <Badge tone={live ? 'success' : scheduled ? 'primary' : 'neutral'} dot>{live ? 'En ligne' : scheduled ? `Programmée le ${fmtDate(a.startsAt)}` : a.active ? 'Terminée' : 'Désactivée'}</Badge>
                  <Badge>{AUDIENCE_LABEL[a.audience] ?? a.audience}</Badge>
                  <span className="text-[12px] text-muted-foreground">créée {fmtRelative(a.createdAt)}{a.endsAt && ` · jusqu’au ${fmtDate(a.endsAt)}`}</span>
                  <div className="ml-auto flex items-center gap-1">
                    <AnnouncementDialog initial={{ id: a.id, title: a.title, message: a.message, tone: a.tone, audience: a.audience, linkUrl: a.linkUrl, linkLabel: a.linkLabel, startsAt: iso(a.startsAt), endsAt: iso(a.endsAt) }} />
                    <ActionButton action={toggleAnnouncement.bind(null, a.id, !a.active)} label={a.active ? 'Désactiver' : 'Réactiver'} icon={<Power />} size="icon-sm" variant="ghost" success={a.active ? 'Annonce désactivée' : 'Annonce réactivée'} />
                    <ActionButton action={deleteAnnouncement.bind(null, a.id)} label="Supprimer" icon={<Trash2 />} size="icon-sm" variant="ghost" danger confirmLabel="Supprimer" confirm={{ title: 'Supprimer cette annonce ?' }} success="Annonce supprimée" />
                  </div>
                </div>
                {/* Aperçu fidèle du bandeau de l'app */}
                <div className="p-5 pt-3">
                  <div className={cn('flex items-start gap-3 border px-4 py-3 text-[13.5px]', t.box)}>
                    <t.icon className={cn('mt-0.5 size-4 shrink-0', t.color)} />
                    <div>
                      {a.title && <p className="font-medium">{a.title}</p>}
                      <p className={cn(a.title && 'text-foreground/80')}>{a.message}</p>
                      {a.linkUrl && <p className="mt-1 font-mono text-[12.5px] font-medium text-primary-strong">{a.linkLabel || 'En savoir plus'} ↗</p>}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
