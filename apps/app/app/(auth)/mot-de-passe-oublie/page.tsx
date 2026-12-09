'use client';
import { useState } from 'react';
import Link from 'next/link';
import { authClient } from '@/lib/auth-client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <Card className="p-5 sm:p-7">
      <h1 className="display text-[26px] sm:text-[30px]">Mot de passe oublié</h1>
      {sent ? (
        <p className="mt-4 text-sm">Si un compte existe pour <b>{email}</b>, vous allez recevoir un lien pour choisir un nouveau mot de passe.</p>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={async (e) => { e.preventDefault(); await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/reinitialiser` }).catch(() => {}); setSent(true); }}>
          <p className="text-sm text-muted-foreground">Ce mot de passe sert à votre compte. Le réinitialiser ne touche pas aux données de votre atelier.</p>
          <Field label="E-mail"><Input type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" /></Field>
          <Button size="lg" className="w-full">Recevoir le lien</Button>
        </form>
      )}
      <Link href="/login" className="mt-3 flex min-h-10 items-center justify-center text-sm text-primary-strong hover:underline">Retour à la connexion</Link>
    </Card>
  );
}
