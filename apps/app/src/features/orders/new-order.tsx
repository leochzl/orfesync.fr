'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { clientName } from '@/lib/domain/clients';
import { DEFAULT_STEPS, ORDER_TYPE_HINT, ORDER_TYPE_LABEL, createOrder, type OrderType } from '@/lib/domain/orders';
import { NewClientDialog } from '@/features/clients/client-form';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { cn } from '@/lib/utils';

export function NewOrderForm({ clientId: initialClient }: { clientId?: string }) {
  const router = useRouter();
  const clients = useTable('clients');
  const [clientId, setClientId] = useState(initialClient ?? '');
  const [type, setType] = useState<OrderType>('custom');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [newClient, setNewClient] = useState(false);
  return (
    <Card className="max-w-3xl">
      <CardBody className="grid gap-5 pt-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Cliente ou client">
            <Select value={clientId} onValueChange={setClientId} placeholder="Choisir…" options={clients.map((c) => ({ value: c.id, label: clientName(c), hint: c.email, group: c.kind === 'b2b' ? 'Boutiques' : 'Particuliers' }))} />
          </Field>
          <Button variant="outline" onClick={() => setNewClient(true)}><UserPlus />Nouveau</Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Type de commande">
          {(Object.keys(ORDER_TYPE_LABEL) as OrderType[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
              className={cn('border p-3 text-left', type === t ? 'border-primary bg-primary-soft' : 'hover:bg-muted')}>
              <p className="font-medium">{ORDER_TYPE_LABEL[t]}</p>
              <p className="text-[12.5px] text-muted-foreground">{ORDER_TYPE_HINT[t]}</p>
            </button>
          ))}
        </div>
        <p className="text-[12.5px] text-muted-foreground">Étapes proposées : {DEFAULT_STEPS[type].join(' → ')}. Modifiables ensuite.</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <Field label="Titre"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'transformation' ? 'Chevalière avec l’or de sa grand-mère' : type === 'repair' ? 'Chaîne cassée, fermoir à changer' : 'Bague de fiançailles, or 750'} /></Field>
          <Field label="Pour le"><DateInput value={dueDate} onValueChange={setDueDate} /></Field>
        </div>
        <Field label="Notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Tour de doigt, pierre, budget, gravure…" /></Field>
        <div className="flex justify-end">
          <Button onClick={async () => {
            try {
              const o = await createOrder(db(), { clientId, type, title, dueDate: dueDate || undefined, notes });
              router.replace(`/commandes/fiche?id=${o.id}`);
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}>Créer la commande</Button>
        </div>
      </CardBody>
      <NewClientDialog open={newClient} onOpenChange={setNewClient} onCreated={setClientId} />
    </Card>
  );
}
