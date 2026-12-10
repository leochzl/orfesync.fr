'use client';
/**
 * Réglages › Parrainage (docs/9_PROPAGATION.md §5) : lien à copier ou partager, QR à imprimer (stand de salon),
 * compteurs. Le code et les compteurs viennent du serveur (GET /api/referral) ; rien n'est calculé ici.
 */
import { useEffect, useState } from 'react';
import { BadgeCheck, CalendarPlus, Copy, Download, Gift, Loader2, Share2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useWorkshop } from '@/lib/hooks';
import { workshopName } from '@/lib/domain/workshop';
import { useDemo } from '@/features/demo/demo';
import { isDemo } from '@/lib/demo/mode';
import { downloadBlob } from '@/lib/download';
import { QrCode } from '@/components/qr';
import { Card, CardBody, CardHeader, KpiCard } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { money } from '@/lib/utils';

type Info = {
  code: string;
  url: string;
  qrUrl: string;
  stats: { signups: number; subscribers: number; monthsEarned: number };
  rules: { referredBonusDays: number; referrerRewardCents: number; yearlyCap: number };
};

export function ReferralSettings() {
  const demo = useDemo();
  const w = useWorkshop();
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isDemo()) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return setError('Hors ligne : votre lien s’affichera une fois connecté(e).');
    let gone = false;
    fetch(`/api/referral?${new URLSearchParams({ hint: workshopName(w) })}`, { credentials: 'include', cache: 'no-store' })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as Info & { error?: string };
        if (gone) return;
        if (!r.ok) setError(r.status === 401 ? 'Reconnectez-vous pour voir votre lien.' : j.error ?? 'Parrainage indisponible pour le moment.');
        else setInfo(j);
      })
      .catch(() => !gone && setError('Parrainage indisponible pour le moment.'));
    return () => { gone = true; };
  }, [demo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (demo) {
    return (
      <Card>
        <CardHeader title="Parrainage" icon={<Gift />} />
        <CardBody className="space-y-2 text-[14px]">
          <p>Vous êtes dans l’atelier d’exemple : le parrainage est lié à votre vrai compte.</p>
          <p className="text-muted-foreground">Quittez la démonstration (Réglages › Données de test) pour retrouver votre lien de parrainage.</p>
        </CardBody>
      </Card>
    );
  }

  const share = async () => {
    if (!info) return;
    const text = `J’utilise OrfèSync pour gérer mon atelier de bijoux (matière, dépôts, ventes). Avec ce lien, vous avez un mois d’essai offert en plus :`;
    if (navigator.share) {
      await navigator.share({ title: 'OrfèSync', text, url: info.url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(`${text} ${info.url}`);
      toast.success('Message copié');
    }
  };

  const downloadQr = async () => {
    if (!info) return;
    const { toDataURL } = await import('qrcode');
    const dataUrl = await toDataURL(info.qrUrl, { width: 1200, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#221a1a', light: '#ffffff' } });
    downloadBlob(`orfesync-${info.code}.png`, await (await fetch(dataUrl)).blob());
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Votre lien de parrainage" icon={<Gift />} description="Un atelier qui s’inscrit avec ce lien a un mois d’essai en plus ; vous gagnez un mois quand il s’abonne." />
        <CardBody className="space-y-4">
          {!info && !error && <p className="flex items-center gap-2 text-[13.5px] text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Chargement…</p>}
          {error && <p className="text-[13.5px] text-muted-foreground">{error}</p>}
          {info && (
            <>
              <div className="flex gap-2">
                <Input readOnly value={info.url} className="font-mono text-[12px]" onFocus={(e) => e.currentTarget.select()} />
                <Button variant="outline" size="icon" aria-label="Copier le lien" onClick={async () => { await navigator.clipboard.writeText(info.url); toast.success('Lien copié'); }}><Copy /></Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={share}><Share2 /> Partager</Button>
                <Button variant="outline" onClick={() => downloadQr().catch((e) => toast.error((e as Error).message))}><Download /> QR à imprimer</Button>
              </div>
              <div className="flex flex-wrap items-center gap-4 border-t pt-4">
                <div className="border bg-white p-2"><QrCode value={info.qrUrl} size={116} title="QR de parrainage" /></div>
                <div className="max-w-sm text-[13px] text-muted-foreground">
                  <p>Votre code : <span className="font-mono text-foreground">{info.code}</span></p>
                  <p className="mt-1">Imprimez le QR pour votre stand de salon : une créatrice voisine le scanne et arrive sur OrfèSync avec votre invitation.</p>
                </div>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {info && (
        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard icon={<UserPlus />} label="Ateliers inscrits" value={info.stats.signups} />
          <KpiCard icon={<BadgeCheck />} label="Abonnés" value={info.stats.subscribers} />
          <KpiCard icon={<CalendarPlus />} label="Mois gagnés" value={info.stats.monthsEarned} hint={`plafond ${info.rules.yearlyCap} par an`} />
        </div>
      )}

      <Card>
        <CardHeader title="Comment ça marche" />
        <CardBody className="space-y-2 text-[13.5px] text-muted-foreground">
          <p>Vos envois font le travail : bons de dépôt, relevés, portail boutique, vitrine et certificats portent la mention « Propulsé par OrfèSync » avec votre lien (et un QR sur les documents pour les boutiques). Vous pouvez la retirer dans Réglages › Atelier.</p>
          <p>L’atelier invité a {info?.rules.referredBonusDays ?? 30} jours d’essai en plus. Quand il s’abonne, vous gagnez un mois : {money(info?.rules.referrerRewardCents ?? 900)} déduits de votre prochaine facture si vous êtes abonné(e), sinon 30 jours d’essai en plus.</p>
          <p>Le parrainage ne s’applique qu’aux nouveaux comptes et jamais à votre propre compte. Conditions susceptibles d’évoluer.</p>
        </CardBody>
      </Card>
    </div>
  );
}
