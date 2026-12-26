/**
 * POST /api/contact `{ name, email, message, website, product?, variant? }` → `{ ok }` (docs/17_SITE_BOUTIQUE.md §8).
 * `product` (slug) + `variant` (id) : demande de fabrication d'une pièce épuisée ; le nom et le lien viennent du catalogue publié.
 * Pot de miel `website`, 5 envois par heure et par adresse IP (mémoire du Worker : suffisant en V1), e-mail à l'atelier
 * via Resend avec `reply_to` = visiteuse. Rien n'est stocké.
 */
import { NextResponse } from 'next/server';
import { fixtureMode, siteFromRequest } from '@/core/site';

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return false;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const field = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');

export async function POST(req: Request) {
  const ctx = await siteFromRequest(req);
  if (!ctx) return NextResponse.json({ error: 'Site introuvable.' }, { status: 404 });
  if (ctx.gate !== 'open') return NextResponse.json({ error: 'Le formulaire n’est pas disponible pour le moment.' }, { status: 409 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });

  // Pot de miel : un robot remplit le champ caché ; on répond comme si tout allait bien.
  if (field(body.website, 200)) return NextResponse.json({ ok: true });

  const name = field(body.name, 120);
  const email = field(body.email, 200);
  const message = field(body.message, 5000);
  if (!name || !message) return NextResponse.json({ error: 'Indiquez votre nom et votre message.' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ error: 'Votre adresse e-mail semble incomplète.' }, { status: 400 });

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'inconnue';
  if (limited(`${ctx.site.id}:${ip}`)) return NextResponse.json({ error: 'Trop de messages envoyés. Réessayez dans une heure.' }, { status: 429 });

  const { site } = ctx;
  const to = site.settings.notifyEmail ?? site.content.contact.email ?? site.settings.legal.email;
  const siteName = site.content.brand.name;

  // Demande de fabrication : la pièce est retrouvée dans le catalogue publié (jamais le nom envoyé par le navigateur).
  const productSlug = field(body.product, 200);
  const product = productSlug ? site.catalog.products.find((p) => p.slug === productSlug) : undefined;
  if (productSlug && !product) return NextResponse.json({ error: 'Cette pièce n’est plus au catalogue.' }, { status: 404 });
  const variant = product ? product.variants.find((v) => v.id === field(body.variant, 200)) : undefined;
  const pieceLabel = product ? `${product.name}${variant && product.variants.length > 1 && variant.label ? ` (${variant.label})` : ''}` : '';
  const pieceUrl = product ? `${ctx.origin}/shop/p/${product.slug}` : '';

  const subject = product ? `Demande de fabrication : ${pieceLabel}` : `Message de ${name} depuis votre site`;
  const intro = product ? `${name} aimerait que vous fabriquiez à nouveau cette pièce, épuisée sur votre site :\n${pieceLabel}\n${pieceUrl}\n\n` : '';
  const source = product ? 'la fiche de la pièce' : 'le formulaire de contact';
  const text = `${intro}${message}\n\n—\n${name} <${email}>\nEnvoyé depuis ${source} sur ${ctx.origin}. Répondez directement à cet e-mail.`;
  const introHtml = product
    ? `<p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;margin:0 0 20px;padding:14px 16px;background:#fdf8e3">${esc(name)} aimerait que vous fabriquiez à nouveau cette pièce, épuisée sur votre site :<br><a href="${esc(pieceUrl)}" style="color:#111;font-weight:bold">${esc(pieceLabel)}</a></p>`
    : '';
  const html = `${introHtml}<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#111">${esc(message).replace(/\n/g, '<br>')}</div><hr style="border:none;border-top:1px solid #ddd;margin:24px 0"><p style="font-family:Arial,sans-serif;font-size:13px;color:#555">${esc(name)} &lt;${esc(email)}&gt;<br>Envoyé depuis ${source} sur ${esc(ctx.origin)}. Répondez directement à cet e-mail.</p>`;

  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? process.env.EMAIL_FROM;
  if (!key || !from || !to || fixtureMode()) {
    if (process.env.NODE_ENV === 'production' && !fixtureMode()) {
      console.error('[contact] envoi impossible (RESEND_API_KEY, RESEND_FROM ou destinataire manquant)', site.slug);
      return NextResponse.json({ error: 'Le formulaire est momentanément indisponible. Écrivez-nous directement par e-mail.' }, { status: 503 });
    }
    console.log('[contact] (dev, non envoyé)', { site: site.slug, to, from: email, subject, message: message.slice(0, 200) });
    return NextResponse.json({ ok: true });
  }

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    // Expéditeur : adresse technique d'OrfèSync, au nom de l'atelier.
    body: JSON.stringify({ from: from.includes('<') ? from.replace(/^[^<]*/, `${siteName.replace(/[<>"]/g, '')} `) : `${siteName.replace(/[<>"]/g, '')} <${from}>`, to: [to], reply_to: email, subject, text, html }),
  }).catch(() => null);
  if (!r?.ok) {
    console.error('[contact] Resend', r?.status, site.slug);
    return NextResponse.json({ error: 'Le message n’a pas pu partir. Réessayez plus tard ou écrivez-nous directement.' }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
