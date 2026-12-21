/** 404 : dans la mise en page du site s'il existe, sinon page sobre. */
import { headers } from 'next/headers';
import { normalizeHost } from '@/core/host';
import { maybePageContext } from '@/core/page';

export const metadata = { title: 'Page introuvable', robots: { index: false, follow: false } };

export default async function NotFound() {
  const host = normalizeHost((await headers()).get('host'));
  const pc = host ? await maybePageContext(host) : null;
  if (pc && pc.ctx.gate === 'open') return <pc.theme.Status site={pc.site} kind="notfound" />;
  return (
    <main style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', fontFamily: 'Georgia, serif', background: '#0b0b0a', color: '#fdf8e3', textAlign: 'center', padding: '2rem' }}>
      <div>
        <p style={{ letterSpacing: '0.2em', textTransform: 'uppercase', fontSize: '0.75rem', fontFamily: 'system-ui, sans-serif' }}>Erreur 404</p>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 400, margin: '1rem 0' }}>Site introuvable</h1>
        <p style={{ opacity: 0.75 }}>Aucune boutique n’est publiée à cette adresse.</p>
      </div>
    </main>
  );
}
