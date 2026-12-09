'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { ArrowLeft, Check, Download, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Checkbox } from './ui/input';
import { authClient } from '@/lib/auth-client';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Field, Input } from './ui/input';
import { CopyField } from './copy-button';

/** Même minimum que le serveur (packages/auth : minPasswordLength). */
const MIN_PASSWORD = 8;

function Codes({ codes }: { codes: string[] }) {
  const download = () => {
    const blob = new Blob([`Codes de secours — OrfèSync Admin\nChaque code ne sert qu’une fois.\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'orfesync-admin-codes-de-secours.txt' });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5 border bg-brand-50/50 p-3 font-mono text-[13px]">{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={download}><Download /> Télécharger les codes</Button>
    </div>
  );
}

/** Changement du mot de passe du compte admin (Better Auth `/change-password` → e-mail de sécurité automatique). */
function PasswordForm() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [revoke, setRevoke] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const tooShort = next.length > 0 && next.length < MIN_PASSWORD;
  const mismatch = confirm.length > 0 && next !== confirm;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < MIN_PASSWORD || next !== confirm) return;
    if (next === current) return setError('Le nouveau mot de passe doit être différent de l’actuel.');
    setBusy(true); setError('');
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: revoke });
    setBusy(false);
    if (error) return setError(error.status === 400 || error.code === 'INVALID_PASSWORD' ? 'Mot de passe actuel incorrect.' : error.status === 429 ? 'Trop de tentatives, réessayez dans une minute.' : error.message ?? 'Modification impossible.');
    setCurrent(''); setNext(''); setConfirm(''); setDone(true);
    toast.success('Mot de passe modifié', { description: revoke ? 'Vos autres sessions ont été fermées.' : undefined });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Mot de passe actuel"><Input type="password" required autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); setDone(false); }} className="h-11" /></Field>
      <Field label="Nouveau mot de passe" hint={tooShort ? undefined : `${MIN_PASSWORD} caractères minimum. Une phrase de plusieurs mots est idéale.`}>
        <Input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={next} onChange={(e) => { setNext(e.target.value); setDone(false); }} className="h-11" aria-invalid={tooShort} />
        {tooShort && <p className="text-xs text-danger">Encore {MIN_PASSWORD - next.length} caractère{MIN_PASSWORD - next.length > 1 ? 's' : ''} au minimum.</p>}
      </Field>
      <Field label="Confirmation">
        <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-11" aria-invalid={mismatch} />
        {mismatch && <p className="text-xs text-danger">Les deux mots de passe ne correspondent pas.</p>}
      </Field>
      <Checkbox checked={revoke} onChange={(e) => setRevoke(e.target.checked)} label="Déconnecter mes autres sessions" />
      {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      {done && <p className="flex items-center gap-2 border border-success/25 bg-success-soft px-3 py-2 text-sm"><Check className="size-4 text-success" /> Mot de passe modifié. Un e-mail de confirmation vous a été envoyé.</p>}
      <Button className="w-full" size="lg" disabled={busy || next.length < MIN_PASSWORD || next !== confirm || !current}>{busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Changer le mot de passe</Button>
      <p className="text-[12px] text-muted-foreground">C’est le mot de passe de votre compte OrfèSync : il change aussi pour l’app si vous l’utilisez avec ce compte.</p>
    </form>
  );
}

/** Mise en place de la 2FA TOTP : mot de passe → QR code + codes de secours → code de vérification. */
export function TwoFactorSetup({ enabled, required, email }: { enabled: boolean; required: boolean; email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<{ qr: string; secret: string; codes: string[] } | null>(null);
  const [code, setCode] = useState('');
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const { data, error } = await authClient.twoFactor.enable({ password });
    if (error || !data || !('totpURI' in data)) { setBusy(false); return setError(error?.status === 400 ? 'Mot de passe incorrect.' : error?.message ?? 'Activation impossible.'); }
    const secret = new URL(data.totpURI).searchParams.get('secret') ?? '';
    setSetup({ qr: await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220, color: { dark: '#3d1013', light: '#ffffff' } }), secret, codes: data.backupCodes });
    setBusy(false);
  };
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const { error } = await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, '') });
    setBusy(false);
    if (error) return setError('Code incorrect : vérifiez l’heure de votre téléphone et réessayez.');
    router.replace('/');
    router.refresh();
  };
  const regenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const { data, error } = await authClient.twoFactor.generateBackupCodes({ password });
    setBusy(false);
    if (error || !data) return setError('Mot de passe incorrect.');
    setNewCodes(data.backupCodes);
  };

  if (enabled) {
    return (
      <>
        <div className="text-center"><h1 className="display text-[30px] sm:text-[34px]">Sécurité</h1><p className="mt-2 text-[14.5px] text-muted-foreground">Compte admin {email}</p></div>
        <Card className="mt-7 p-5 sm:p-7">
          <h2 className="mb-4 flex items-center gap-2 text-[15.5px] font-semibold"><KeyRound className="size-4 text-brand-600" /> Mot de passe</h2>
          <PasswordForm />
        </Card>
        <Card className="mt-5 space-y-4 p-5 sm:p-7">
          <h2 className="flex items-center gap-2 text-[15.5px] font-semibold"><ShieldCheck className="size-4 text-success" /> Double authentification active</h2>
          {newCodes ? (
            <><p className="text-[13.5px]">Nouveaux codes de secours (les anciens ne marchent plus) :</p><Codes codes={newCodes} /></>
          ) : (
            <form onSubmit={regenerate} className="space-y-3">
              <Field label="Régénérer les codes de secours" hint="Saisissez votre mot de passe actuel."><Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              {error && <p className="text-sm text-danger">{error}</p>}
              <Button variant="outline" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Nouveaux codes</Button>
            </form>
          )}
        </Card>
        <Link href="/reglages" className="mt-5 inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground hover:text-brand-600"><ArrowLeft className="size-3.5" /> Retour à l’admin</Link>
      </>
    );
  }

  return (
    <>
      <div className="text-center">
        <h1 className="display text-[30px]">Activez la double authentification</h1>
        <p className="mt-2 text-[14.5px] text-muted-foreground">{required ? 'Obligatoire pour accéder à l’admin. Deux minutes, une seule fois.' : 'Recommandée.'}</p>
      </div>
      <Card className="mt-7 p-5 sm:p-7">
        {!setup ? (
          <form onSubmit={start} className="space-y-4">
            <p className="text-[13.5px] text-muted-foreground">Il vous faut une application d’authentification sur votre téléphone (1Password, Google Authenticator, Authy…).</p>
            <Field label="Votre mot de passe"><Input type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" /></Field>
            {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
            <Button size="lg" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Continuer</Button>
          </form>
        ) : (
          <form onSubmit={confirm} className="space-y-5">
            <div>
              <p className="eyebrow mb-2">1. Scannez ce QR code</p>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={setup.qr} alt="QR code à scanner avec l’application d’authentification" width={160} height={160} className="border" />
                <div className="min-w-0 flex-1 text-[12.5px] text-muted-foreground">Ou saisissez cette clé à la main :<CopyField value={setup.secret} className="mt-1.5" /></div>
              </div>
            </div>
            <div><p className="eyebrow mb-2">2. Gardez vos codes de secours</p><Codes codes={setup.codes} /></div>
            <Field label="3. Code affiché par l’application">
              <Input required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} className="h-12 text-center font-mono text-[20px] tracking-[0.3em]" placeholder="000000" />
            </Field>
            {error && <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
            <Button size="lg" className="w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Activer et entrer</Button>
          </form>
        )}
        <button type="button" onClick={async () => { await authClient.signOut(); router.replace('/login'); }} className="mx-auto mt-4 flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><LogOut className="size-3.5" /> Se déconnecter</button>
      </Card>
    </>
  );
}
