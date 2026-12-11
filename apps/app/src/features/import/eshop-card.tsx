'use client';
import { ArrowDownToLine, ArrowUpFromLine, Globe, Receipt, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useWorkshop } from '@/lib/hooks';
import { useImportWizard } from './store';
import { PLATFORM_LABEL, eshopExportOpts, exportForEshop } from './eshop';

/** Réglages → Import & export : échanges avec la boutique en ligne (docs/11_ESHOP.md). */
export function EshopCard() {
  const w = useWorkshop();
  const open = useImportWizard((s) => s.openWizard);
  const shop = w.eshop;
  const exp = (pl: 'squarespace' | 'shopify') => {
    const n = exportForEshop(pl, eshopExportOpts(w));
    if (!n) toast.info('Aucun modèle à exporter.');
    else toast.success(`Fichier prêt : ${n} déclinaison${n > 1 ? 's' : ''}. Importez-le dans ${PLATFORM_LABEL[pl]} (voir les étapes ci-dessous).`);
  };
  return (
    <Card>
      <CardHeader title="Boutique en ligne" icon={<ShoppingBag />}
        description={shop ? `${PLATFORM_LABEL[shop.platform]} · ${shop.url}` : 'Squarespace ou Shopify : votre catalogue, vos ventes en ligne et votre stock, sans tout retaper.'} />
      <CardBody className="grid gap-3 text-[14px] lg:grid-cols-3">
        <Step icon={<ArrowDownToLine />} title="1. Catalogue → OrfèSync" text="Modèles, déclinaisons, prix et stock de la boutique. Les pièces en stock entrent à l’atelier ; références et identifiants sont gardés.">
          <Button size="sm" onClick={() => open({ entity: 'catalog', mode: 'shop' })}><Globe /> Lire ma boutique</Button>
          <Button size="sm" variant="outline" onClick={() => open({ entity: 'catalog', mode: 'file' })}>Export produits (CSV)</Button>
        </Step>
        <Step icon={<Receipt />} title="2. Ventes → OrfèSync" text="L’export des commandes (Commerce → Commandes → Télécharger CSV) : chaque commande devient une vente, la pièce sort du stock. Une fois par semaine suffit ; les commandes déjà importées sont reconnues.">
          <Button size="sm" variant="outline" onClick={() => open({ entity: 'eshopOrders', mode: 'file' })}>Importer les commandes</Button>
        </Step>
        <Step icon={<ArrowUpFromLine />} title="3. OrfèSync → boutique" text="Prix publics et pièces disponibles à l’atelier (pas celles en dépôt ou au salon). Squarespace : Commerce → Produits → Importer. Shopify : Produits → Importer, « Remplacer les produits ayant le même identifiant ».">
          <Button size="sm" variant="outline" onClick={() => exp('squarespace')}>Fichier Squarespace</Button>
          <Button size="sm" variant="outline" onClick={() => exp('shopify')}>Fichier Shopify</Button>
        </Step>
        <p className="text-[12.5px] text-muted-foreground lg:col-span-3">
          Tout passe par des fichiers : aucune formule particulière n’est nécessaire. Rythme conseillé : chaque semaine ou après un salon, importez les commandes (2) puis renvoyez le fichier produits (3) ; entre deux échanges, une pièce vendue ailleurs peut rester affichée en stock sur la boutique.
        </p>
      </CardBody>
    </Card>
  );
}

function Step({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border p-3">
      <p className="flex items-center gap-2 font-medium [&_svg]:size-4 [&_svg]:text-primary">{icon}{title}</p>
      <p className="flex-1 text-[12.5px] text-muted-foreground">{text}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
