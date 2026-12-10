'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { useAccount } from '@/lib/account';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/input';
import { captureReferral, claimPendingReferral } from '@/lib/referral';

const WEB = process.env.NEXT_PUBLIC_WEB_URL ?? 'https://orfesync.fr';

/** Inscription libre (docs/2_ARCHITECTURE.md §9) : essai gratuit sans carte bancaire, puis configuration guidée. */
function SignUp() {
  const router = useRouter();
  const check = useAccount((s) => s.check);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cgu, setCgu] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Parrainage : ?ref= (lien du site) ou cookie du site ; transmis après la création du compte.
  const params = useSearchParams();
  const [referred, setReferred] = useState(false);
  useEffect(() => setReferred(!!captureReferral(new URLSearchParams(params.toString()))), [params]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cgu) return setError('Merci d’accepter les conditions d’utilisation.');
    setBusy(true);
    setError('');
    const { error } = await authClient.signUp.email({ name: name.trim(), email: email.trim(), password });
    if (error) {
      setError(error.code === 'USER_ALREADY_EXISTS' || error.status === 422 ? 'Un compte existe déjà avec cet e-mail : connectez-vous.' : error.message ?? 'Inscription impossible.');
      setBusy(false);
      return;
    }
    await claimPendingReferral();
    await check();
    router.replace('/bienvenue');
  };
  return (
    <>
      <div className="text-center">
        <h1 className="display text-[30px] sm:text-[34px]">Créer mon atelier</h1>
        <p className="mt-2 text-[14.5px] text-muted-foreground">Essai gratuit, sans carte bancaire. 9 € par mois ensuite, sans engagement.</p>
        {referred && <p className="mx-auto mt-3 inline-block border border-primary/20 bg-primary-soft px-3 py-1.5 text-[13px] text-primary-strong">Invitation d’un atelier : 1 mois d’essai offert en plus.</p>}
      </div>
      <Card className="mt-6 p-5 sm:mt-8 sm:p-7">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Prénom et nom"><Input autoComplete="name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} className="h-11" /></Field>
          <Field label="E-mail"><Input type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required placeholder="vous@atelier.fr" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" /></Field>
          <Field label="Mot de passe (8 caractères min.)"><Input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" /></Field>
          <Checkbox checked={cgu} onChange={(e) => setCgu(e.target.checked)} label={<span className="text-[13px]">J’accepte les <a href={`${WEB}/cgu`} target="_blank" rel="noopener" className="underline">conditions d’utilisation</a> et la <a href={`${WEB}/confidentialite`} target="_blank" rel="noopener" className="underline">politique de confidentialité</a>.</span>} />
          {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-center text-sm text-danger">{error}</p>}
          <Button size="lg" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Créer mon compte</Button>
        </form>
      </Card>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Déjà un compte ? <Link href="/login" className="inline-flex min-h-10 items-center font-medium text-primary-strong hover:underline">Se connecter</Link>
      </p>
    </>
  );
}
export default function Page() { return <Suspense><SignUp /></Suspense>; }
