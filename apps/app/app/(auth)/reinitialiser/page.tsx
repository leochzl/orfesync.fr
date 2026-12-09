'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

function Reset() {
  const token = useSearchParams().get('token') ?? '';
  const router = useRouter();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  return (
    <Card className="p-5 sm:p-7">
      <h1 className="display text-[26px] sm:text-[30px]">Nouveau mot de passe</h1>
      <form className="mt-6 space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await authClient.resetPassword({ newPassword: p1, token });
        if (error) return toast.error(error.message ?? 'Lien invalide ou expiré');
        toast.success('Mot de passe modifié');
        router.replace('/login');
      }}>
        <Field label="Nouveau mot de passe (8 caractères min.)"><Input type="password" autoComplete="new-password" minLength={8} required value={p1} onChange={(e) => setP1(e.target.value)} className="h-11" /></Field>
        <Field label="Confirmation"><Input type="password" autoComplete="new-password" required value={p2} onChange={(e) => setP2(e.target.value)} className="h-11" /></Field>
        <Button size="lg" className="w-full" disabled={!token || p1.length < 8 || p1 !== p2}>Enregistrer</Button>
      </form>
    </Card>
  );
}
export default function Page() { return <Suspense><Reset /></Suspense>; }
