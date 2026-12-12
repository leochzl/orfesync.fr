'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/components/ui/confirm';

/** Boutons « Vendue » / « Annuler » du portail boutique public (sans compte). */
export function PortalPieceActions({ token, pieceRef, sold, canCancel }: { token: string; pieceRef: string; sold: boolean; canCancel: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);

  async function send(action: 'declare' | 'cancel') {
    const r = await fetch(`/api/portal/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ref: pieceRef, ...(action === 'declare' ? { date } : {}) }),
    });
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) {
      toast.error(j.error ?? 'Action impossible, réessayez.');
      return;
    }
    toast.success(action === 'declare' ? 'Vente enregistrée, merci !' : 'Déclaration annulée.');
    setAsking(false);
    router.refresh();
  }

  if (sold) {
    return canCancel ? (
      <Button size="sm" variant="ghost" className="mt-1 print:hidden" onClick={async () => {
        if (await confirmDialog({ title: 'Annuler la déclaration de vente ?', description: 'La pièce redevient « en boutique » pour la créatrice.', confirmLabel: 'Annuler la vente', cancelLabel: 'Garder' })) await send('cancel');
      }}>
        Annuler
      </Button>
    ) : null;
  }
  if (!asking) {
    return (
      <Button size="sm" variant="outline" className="mt-1 print:hidden" onClick={() => setAsking(true)}>
        Vendue
      </Button>
    );
  }
  return (
    <div className="mt-1 flex flex-col items-end gap-1.5 print:hidden">
      <label className="text-[12px] text-muted-foreground">
        Vendue le{' '}
        <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="border px-1.5 py-1 text-[13px]" />
      </label>
      <div className="flex gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Retour</Button>
        <Button size="sm" onClick={() => send('declare')}>Confirmer</Button>
      </div>
    </div>
  );
}

export function PrintButton() {
  return (
    <Button size="sm" variant="ghost" className="ml-auto print:hidden" onClick={() => window.print()}>
      <Printer /> Imprimer
    </Button>
  );
}
