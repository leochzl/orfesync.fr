'use client';
import { useEffect } from 'react';
import { useData } from '@/lib/data';
import { startOutbox } from '@/lib/domain/outbox';

/** Vide la file d'envoi (e-mails hors ligne) au chargement et à chaque retour du réseau. */
export function OutboxRunner() {
  const store = useData((s) => s.store);
  useEffect(() => {
    if (store) startOutbox(store);
  }, [store]);
  return null;
}
