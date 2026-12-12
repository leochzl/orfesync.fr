'use client';
import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { saveEshop } from '@/lib/domain/eshop';
import { PLATFORM_LABEL } from './eshop';

/** Réglages → Import & export : entrée vers le module Boutique en ligne (docs/11_ESHOP.md). */
export function EshopCard() {
  const w = useWorkshop();
  const on = !!w.eshop?.enabled;
  const p = w.eshop?.platform;
  return (
    <Card>
      <CardHeader title="Boutique en ligne" icon={<ShoppingCart />}
        description={on && p ? `${PLATFORM_LABEL[p]}${w.eshop?.url ? ` · ${w.eshop.url.replace(/^https?:\/\//, '')}` : ''}` : 'Squarespace, Shopify, WooCommerce ou Etsy : ventes en ligne dans le stock et la compta, stock à jour sur la boutique.'}
        action={on ? <Button asChild size="sm"><Link href="/boutique">Ouvrir</Link></Button> : <Button size="sm" variant="outline" onClick={() => void saveEshop(db(), { enabled: true })}>Activer</Button>} />
      {!on && <CardBody className="pt-0 text-[12.5px] text-muted-foreground">Ajoute « Boutique en ligne » au menu Ventes. Désactivable dans Mes modules.</CardBody>}
    </Card>
  );
}
