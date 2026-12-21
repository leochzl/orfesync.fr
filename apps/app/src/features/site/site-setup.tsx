'use client';
import { CheckCircle2, ChevronDown, Circle, CircleDashed, ExternalLink, Loader2, Power, PowerOff } from 'lucide-react';
import { toast } from 'sonner';
import { blockerMessage, LEGAL_FIELD_LABELS } from '@orfesync/site-kit';
import { SiteApiError, siteApi, type MySite } from '@/lib/site-api';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/components/ui/confirm';
import { cn, fmtDate } from '@/lib/utils';
import { useMySite } from './use-my-site';
import { useBusy } from './site-shared';
import type { SiteTab } from './site-page';

type StepState = 'done' | 'todo' | 'optional';
const STATE_LABEL: Record<StepState, string> = { done: 'Fait', todo: 'À faire', optional: 'Facultatif' };

interface Step { id: string; title: string; state: StepState; summary: string; body: React.ReactNode }

/** Liste de mise en route (docs/17_SITE_BOUTIQUE.md §4) : chaque étape repliable, état visible. */
export function SiteSetup({ site, goTo }: { site: MySite; goTo: (t: SiteTab) => void }) {
  const set = useMySite((s) => s.set);
  const { busy, run } = useBusy();
  const legalBlocker = site.blockers.find((b) => b.kind === 'legal');
  const hasBlocker = (k: string) => site.blockers.some((b) => b.kind === k);
  const activeDomain = site.domains.find((d) => d.status === 'active');
  const catalogFromApp = site.catalog?.source === 'app' && site.catalog.products > 0;

  const connectStripe = () => run('stripe', async () => { location.href = (await siteApi.stripeConnect()).url; });
  const setStatus = async (status: 'live' | 'paused') => {
    if (status === 'paused' && !(await confirmDialog({ title: 'Mettre le site hors ligne ?', description: 'Les visiteuses verront « Boutique fermée temporairement ». Rien n’est effacé : vous le remettez en ligne quand vous voulez.', confirmLabel: 'Mettre hors ligne' }))) return;
    await run('status', async () => {
      try {
        const r = await siteApi.setStatus(status);
        set(r.site);
        toast.success(status === 'live' ? 'Votre site est en ligne.' : 'Votre site est hors ligne.');
      } catch (e) {
        if (e instanceof SiteApiError && e.status === 409) {
          void useMySite.getState().load();
          throw new Error('Encore quelques étapes avant la mise en ligne (voir la liste).');
        }
        throw e;
      }
    });
  };

  const go = (t: SiteTab, label: string) => <Button variant="outline" size="sm" onClick={() => goTo(t)}>{label}</Button>;

  const steps: Step[] = [
    {
      id: 'adresse', title: 'Adresse', state: 'done', summary: site.urls.subdomain.replace(/^https?:\/\//, ''),
      body: <p>Votre adresse permanente est <b className="break-all font-mono">{site.urls.subdomain.replace(/^https?:\/\//, '')}</b>. Elle reste toujours disponible, même avec votre propre nom de domaine.</p>,
    },
    {
      id: 'contenu', title: 'Contenu', state: site.contentPublishedAt ? 'done' : 'todo',
      summary: site.contentPublishedAt ? `Enregistré le ${fmtDate(site.contentPublishedAt)}` : 'Textes, logo, photos',
      body: <><p>Reprenez les textes et images de votre site actuel, puis ajustez accroche, présentation, à propos, contact et réseaux.</p><div>{go('contenu', 'Modifier le contenu')}</div></>,
    },
    {
      id: 'catalogue', title: 'Catalogue', state: catalogFromApp ? 'done' : 'todo',
      summary: catalogFromApp ? `${site.catalog!.products} produit${site.catalog!.products > 1 ? 's' : ''} · publié le ${fmtDate(site.catalog!.publishedAt)}` : site.catalog?.source === 'import' ? 'Aperçu repris de votre ancienne boutique' : 'Aucun produit publié',
      body: <><p>Les modèles marqués « En ligne » sont publiés avec leur prix public et les pièces disponibles à l’atelier. Après chaque vente intégrée, le catalogue se republie tout seul.</p><div>{go('produits', 'Mes produits en ligne')}</div></>,
    },
    {
      id: 'paiement', title: 'Paiement', state: site.stripe.chargesEnabled ? 'done' : 'todo',
      summary: site.stripe.chargesEnabled ? 'Paiements actifs' : site.stripe.connected ? 'Informations à compléter chez Stripe' : 'Stripe non connecté',
      body: (
        <>
          <p>Les paiements arrivent directement sur <b>votre</b> compte Stripe (frais Stripe à votre charge, aucune commission OrfèSync). Vous gardez l’accès complet à votre tableau de bord Stripe.</p>
          {!site.stripe.chargesEnabled && <div><Button size="sm" disabled={!!busy} onClick={() => void connectStripe()}>{busy === 'stripe' && <Loader2 className="animate-spin" />} {site.stripe.connected ? 'Terminer l’activation' : 'Connecter Stripe'}</Button></div>}
        </>
      ),
    },
    {
      id: 'livraison', title: 'Livraison', state: hasBlocker('shipping') ? 'todo' : 'done',
      summary: site.settings.shipping.methods.length ? site.settings.shipping.methods.map((m) => m.label).join(' · ') : 'Aucun mode de livraison',
      body: <><p>Modes proposés (prix, délai), livraison offerte dès un montant, retrait à l’atelier, pays desservis.</p><div>{go('reglages', 'Réglages de livraison')}</div></>,
    },
    {
      id: 'legal', title: 'Informations légales', state: legalBlocker ? 'todo' : 'done',
      summary: legalBlocker && legalBlocker.kind === 'legal' ? `À compléter : ${legalBlocker.fields.map((f) => LEGAL_FIELD_LABELS[f]).join(', ')}` : 'Complètes',
      body: <><p>Elles alimentent les mentions légales, CGV, confidentialité et livraison &amp; retours : des textes types, à faire relire avant la mise en ligne.</p><div>{go('reglages', 'Compléter')}</div></>,
    },
    {
      id: 'domaine', title: 'Nom de domaine personnalisé', state: activeDomain ? 'done' : 'optional',
      summary: activeDomain ? activeDomain.hostname : site.domains.length ? `${site.domains[0]!.hostname} : en cours de vérification` : 'Par exemple www.votre-atelier.fr',
      body: <><p>Votre propre adresse, en plus du sous-domaine OrfèSync.</p><div>{go('reglages', 'Ajouter un domaine')}</div></>,
    },
    {
      id: 'en-ligne', title: 'Mise en ligne', state: site.status === 'live' ? 'done' : 'todo',
      summary: site.status === 'live' ? `En ligne${site.liveAt ? ` depuis le ${fmtDate(site.liveAt)}` : ''}` : site.status === 'paused' ? 'Hors ligne (boutique fermée temporairement)' : site.blockers.length ? `${site.blockers.length} étape${site.blockers.length > 1 ? 's' : ''} avant la mise en ligne` : 'Prête',
      body: (
        <>
          {site.status !== 'live' && (site.blockers.length
            ? <ul className="list-disc space-y-1 pl-5">{site.blockers.map((b) => <li key={b.kind}>{blockerMessage(b)}</li>)}</ul>
            : <p>Tout est prêt. Vérifiez l’aperçu, puis mettez en ligne.</p>)}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><a href={site.urls.preview} target="_blank" rel="noreferrer"><ExternalLink /> Voir l’aperçu</a></Button>
            {site.status === 'live' && <Button asChild variant="outline" size="sm"><a href={site.urls.primary} target="_blank" rel="noreferrer"><ExternalLink /> Voir mon site</a></Button>}
            {site.status === 'live'
              ? <Button variant="outline" size="sm" disabled={!!busy} onClick={() => void setStatus('paused')}>{busy === 'status' ? <Loader2 className="animate-spin" /> : <PowerOff />} Mettre hors ligne</Button>
              : <Button size="sm" disabled={!!busy || site.blockers.length > 0} onClick={() => void setStatus('live')}>{busy === 'status' ? <Loader2 className="animate-spin" /> : <Power />} Mettre en ligne</Button>}
          </div>
          <p className="text-[12.5px] text-muted-foreground">L’aperçu est privé (lien secret, non référencé) : vous pouvez l’envoyer à une personne de confiance pour relecture.</p>
        </>
      ),
    },
  ];
  const firstTodo = steps.find((s) => s.state === 'todo')?.id;

  return (
    <Card>
      <ol className="divide-y">
        {steps.map((s, i) => (
          <li key={s.id}>
            <details className="group" open={s.id === firstTodo}>
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-muted/50 pointer-coarse:py-3.5 sm:px-5">
                {s.state === 'done' ? <CheckCircle2 className="size-5 shrink-0 text-success" /> : s.state === 'optional' ? <CircleDashed className="size-5 shrink-0 text-muted-foreground" /> : <Circle className="size-5 shrink-0 text-primary" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-medium">{i + 1}. {s.title}</span>
                  <span className="block truncate text-[12.5px] text-muted-foreground">{s.summary}</span>
                </span>
                <Badge tone={s.state === 'done' ? 'success' : s.state === 'todo' ? 'primary' : 'neutral'} className="max-sm:hidden">{STATE_LABEL[s.state]}</Badge>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className={cn('space-y-3 px-4 pb-4 pl-12 text-[13.5px] sm:px-5 sm:pl-13')}>{s.body}</div>
            </details>
          </li>
        ))}
      </ol>
    </Card>
  );
}
