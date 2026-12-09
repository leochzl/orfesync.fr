'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/input';
import { AuthFrame } from '@/components/auth-frame';

function Login() {
  const router = useRouter();
  const refused = useSearchParams().get('refus');
  const [step, setStep] = useState<'password' | 'totp' | 'backup'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState(refused ? 'Ce compte n’a pas les droits d’administration.' : '');
  const [busy, setBusy] = useState(false);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const { data, error } = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (error) return setError(error.status === 429 ? 'Trop de tentatives, réessayez dans une minute.' : 'E-mail ou mot de passe incorrect.');
    if ((data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) return setStep('totp');
    router.replace('/');
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = step === 'totp'
      ? await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, ''), trustDevice: trust })
      : await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice: trust });
    setBusy(false);
    if (r.error) return setError(step === 'totp' ? 'Code incorrect ou expiré.' : 'Code de secours invalide.');
    router.replace('/');
  };

  return (
    <AuthFrame>
      <div className="text-center">
        <h1 className="display text-[30px] sm:text-[34px]">{step === 'password' ? 'Administration' : 'Vérification'}</h1>
        <p className="mt-2 text-[14.5px] text-muted-foreground">{step === 'password' ? 'Connectez-vous avec votre compte admin.' : step === 'totp' ? 'Saisissez le code à 6 chiffres de votre application d’authentification.' : 'Saisissez un de vos codes de secours (usage unique).'}</p>
      </div>
      <Card className="mt-7 p-5 sm:p-7">
        {step === 'password' ? (
          <form className="space-y-4" onSubmit={signIn}>
            <Field label="E-mail"><Input type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" /></Field>
            <Field label="Mot de passe"><Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" /></Field>
            {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-center text-sm text-danger">{error}</p>}
            <Button size="lg" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Se connecter</Button>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={verify}>
            <Field label={step === 'totp' ? 'Code à 6 chiffres' : 'Code de secours'}>
              <Input key={step} required autoFocus autoComplete="one-time-code" inputMode={step === 'totp' ? 'numeric' : 'text'} maxLength={step === 'totp' ? 7 : 24} value={code} onChange={(e) => setCode(e.target.value)} className="h-12 text-center font-mono text-[20px] tracking-[0.3em]" placeholder={step === 'totp' ? '000000' : ''} />
            </Field>
            <Checkbox checked={trust} onChange={(e) => setTrust(e.target.checked)} label="Faire confiance à cet appareil pendant 30 jours" />
            {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-center text-sm text-danger">{error}</p>}
            <Button size="lg" className="w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Vérifier</Button>
            <button type="button" onClick={() => { setStep(step === 'totp' ? 'backup' : 'totp'); setCode(''); setError(''); }} className="mx-auto flex min-h-10 items-center gap-1.5 text-[13px] text-primary-strong hover:underline">
              <KeyRound className="size-3.5" /> {step === 'totp' ? 'Utiliser un code de secours' : 'Utiliser l’application d’authentification'}
            </button>
          </form>
        )}
      </Card>
    </AuthFrame>
  );
}
export default function Page() { return <Suspense><Login /></Suspense>; }
