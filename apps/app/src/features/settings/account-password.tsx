'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, UserRound } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/input';

const MIN = 8;

/** Mot de passe de connexion (compte OrfèSync)  */
export function AccountPasswordCard() {
  const [current, setCurrent] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const mismatch = p2.length > 0 && p1 !== p2;
  const ok = current.length > 0 && p1.length >= MIN && p1 === p2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: p1, revokeOtherSessions: revokeOthers });
    setBusy(false);
    if (error) {
      toast.error(error.code === 'INVALID_PASSWORD' ? 'Mot de passe actuel incorrect' : error.message || 'Impossible de changer le mot de passe');
      return;
    }
    setCurrent(''); setP1(''); setP2('');
    toast.success('Mot de passe modifié');
  }

  return (
    <Card>
      <CardHeader title="Mot de passe de connexion (compte)" icon={<UserRound />} description="Il vous connecte à votre compte OrfèSync, avec votre e-mail. Oublié ? Utilisez « Mot de passe oublié » sur l’écran de connexion." />
      <CardBody>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Mot de passe actuel" className="sm:col-span-2"><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
          <Field label={`Nouveau mot de passe (${MIN} caractères min.)`}><Input type="password" autoComplete="new-password" minLength={MIN} value={p1} onChange={(e) => setP1(e.target.value)} /></Field>
          <Field label="Confirmation" hint={mismatch ? 'Les deux saisies ne correspondent pas' : undefined}><Input type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></Field>
          <Checkbox className="sm:col-span-2" checked={revokeOthers} onChange={(e) => setRevokeOthers(e.target.checked)} label="Déconnecter mes autres appareils" />
          <div className="sm:col-span-2"><Button type="submit" disabled={busy || !ok}>{busy && <Loader2 className="animate-spin" />} Changer le mot de passe</Button></div>
        </form>
      </CardBody>
    </Card>
  );
}
