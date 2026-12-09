'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, PartyPopper } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { useAccount } from '@/lib/account';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

function Invitation() {
  const token = useSearchParams().get('token') ?? '';
  const router = useRouter();
  const check = useAccount((s) => s.check);
  const [info, setInfo] = useState<{ email: string; firstName: string; trialLabel?: string } | null>(null);
  const [error, setError] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void fetch(`/api/invitation?token=${encodeURIComponent(token)}`).then(async (r) => (r.ok ? setInfo(await r.json()) : setError((await r.json()).error ?? 'Invitation invalide')));
  }, [token]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await fetch('/api/invitation', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, password: p1 }) });
    const j = await r.json();
    if (!r.ok) { setError(j.error); setBusy(false); return; }
    await authClient.signIn.email({ email: info!.email, password: p1 });
    await check();
    router.replace('/bienvenue');
  };
  return (
    <Card className="p-5 sm:p-7">
      {error && !info ? (
        <><h1 className="display text-[26px] sm:text-[30px]">Invitation</h1><p className="mt-3 text-sm text-danger">{error}</p></>
      ) : !info ? (
        <Loader2 className="mx-auto animate-spin text-muted-foreground" />
      ) : (
        <>
          <div className="mb-4 grid size-12 place-items-center border border-lav-200 bg-lav-50 text-lav-600"><PartyPopper className="size-5.5" /></div>
          <h1 className="display text-[26px] sm:text-[30px]">Bienvenue {info.firstName} !</h1>
          <p className="mt-1 text-sm text-muted-foreground">Votre essai gratuit de {info.trialLabel ?? '30 jours'} est prêt : il démarre à votre première connexion. Choisissez un mot de passe pour votre compte <b>{info.email}</b>.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Mot de passe (8 caractères min.)"><Input type="password" autoComplete="new-password" minLength={8} required value={p1} onChange={(e) => setP1(e.target.value)} className="h-11" /></Field>
            <Field label="Confirmation"><Input type="password" autoComplete="new-password" required value={p2} onChange={(e) => setP2(e.target.value)} className="h-11" /></Field>
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button size="lg" className="w-full" disabled={busy || p1.length < 8 || p1 !== p2}>{busy && <Loader2 className="animate-spin" />} Créer mon compte</Button>
          </form>
          <p className="mt-4 text-xs text-muted-foreground">Ensuite, une configuration guidée de quelques minutes prépare votre atelier.</p>
        </>
      )}
    </Card>
  );
}
export default function Page() { return <Suspense><Invitation /></Suspense>; }
