'use client';
import { useEffect, useState } from 'react';
import { FlaskConical, Loader2, LogOut, RotateCcw } from 'lucide-react';
import { LocalStore } from '@orfesync/db-local';
import { useData } from '@/lib/data';
import { isDemo, setDemo } from '@/lib/demo/mode';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { confirmDialog } from '@/components/ui/confirm';

/** Mode démonstration lu après le montage (évite un écart d'hydratation). */
export function useDemo(): boolean {
  const [demo, setD] = useState(false);
  useEffect(() => setD(isDemo()), []);
  return demo;
}

/** Ferme la base ouverte et recharge l'app (la porte de données rouvre la bonne base). */
function reopen(path = '/aujourdhui') {
  useData.getState().close();
  window.location.assign(path);
}

export function enterDemo() {
  setDemo(true);
  reopen();
}

export function exitDemo() {
  setDemo(false);
  reopen();
}

/** Repart d'un atelier d'exemple neuf (efface la base de démonstration seulement). */
export async function resetDemo() {
  const { store, accountId, deviceId } = useData.getState();
  if (!isDemo() || !store || !accountId?.startsWith('demo_')) return;
  useData.getState().close();
  const s = await LocalStore.open(`orfesync_${accountId}`, deviceId);
  await s.destroy();
  window.location.assign('/aujourdhui');
}

/** Bandeau permanent en mode démonstration. */
export function DemoBanner() {
  const [busy, setBusy] = useState(false);
  if (!useDemo()) return null;
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 border border-gold/40 bg-gold/10 px-4 py-2.5 text-[13.5px] print:hidden">
      <FlaskConical className="size-4 shrink-0" />
      <p className="min-w-[min(100%,16rem)] flex-1"><b>Mode démonstration</b> : atelier fictif, rien n’est synchronisé ni envoyé. Vos vraies données sont intactes.</p>
      <Button size="sm" variant="ghost" disabled={busy} onClick={async () => { if (await confirmDialog({ title: 'Repartir d’un atelier d’exemple neuf ?', description: 'Ce que vous avez saisi en démonstration sera effacé. Vos vraies données ne sont pas touchées.', confirmLabel: 'Recommencer', danger: true })) { setBusy(true); void resetDemo(); } }}><RotateCcw /> Recommencer</Button>
      <Button size="sm" disabled={busy} onClick={exitDemo}>{busy ? <Loader2 className="animate-spin" /> : <LogOut />} Quitter la démonstration</Button>
    </div>
  );
}

export function DemoStorageNotice() {
  return (
    <Card>
      <CardHeader title="Données & synchro" icon={<FlaskConical />} description="En mode démonstration, l’atelier d’exemple reste sur cet appareil : la synchro et les sauvegardes sont désactivées. Quittez la démonstration pour régler la synchro de votre vrai atelier." />
      <CardBody><Button onClick={exitDemo}><LogOut /> Quitter la démonstration</Button></CardBody>
    </Card>
  );
}
