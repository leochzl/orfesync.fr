'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { useAccount } from '@/lib/account';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

function Login() {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/';
  const check = useAccount((s) => s.check);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await authClient.signIn.email({ email, password });
    if (error) {
      setError(error.status === 401 || error.code === 'INVALID_EMAIL_OR_PASSWORD' ? 'E-mail ou mot de passe incorrect.' : error.message ?? 'Connexion impossible.');
      setBusy(false);
      return;
    }
    await check();
    router.replace(next);
  };
  return (
    <>
      <div className="text-center">
        <h1 className="display text-[30px] sm:text-[34px]">Bon retour</h1>
        <p className="mt-2 text-[14.5px] text-muted-foreground">Connectez-vous pour retrouver votre atelier.</p>
      </div>

      <Card className="mt-6 p-5 sm:mt-8 sm:p-7">
        <form onSubmit={submit} className="space-y-4">
          <Field label="E-mail"><Input type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" required autoFocus placeholder="vous@atelier.fr" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" /></Field>
          <Field label="Mot de passe">
            <Input type="password" autoComplete="current-password" enterKeyHint="go" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
          </Field>
          <div className="-mt-3 text-right">
            <Link href="/mot-de-passe-oublie" className="inline-flex min-h-10 items-center text-[13px] text-primary-strong hover:underline">Mot de passe oublié ?</Link>
          </div>
          {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-center text-sm text-danger">{error}</p>}
          <Button size="lg" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Se connecter</Button>
        </form>
      </Card>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Pas encore de compte ?{' '}
        <Link href="/inscription" className="inline-flex min-h-10 items-center font-medium text-primary-strong hover:underline">Créer mon compte (essai gratuit)</Link>
      </p>
    </>
  );
}
export default function Page() { return <Suspense><Login /></Suspense>; }
