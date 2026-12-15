import { describe, expect, it } from 'vitest';
import { workshopEmail } from '@orfesync/auth/email';

const base = {
  workshop: { name: 'Atelier des Lices', accent: '#1f4e79', logoUrl: 'https://app.orfesync.fr/api/p/' + 'a'.repeat(64) + '.jpg' },
  subject: '12 pièces en dépôt',
  title: '12 pièces de Atelier des Lices chez Maison Garance',
  paragraphs: ['Bonjour,', 'Voici le catalogue.'],
  cta: { label: 'Voir le catalogue', url: 'https://app.orfesync.fr/c/jeton-du-catalogue-123456' },
  audience: 'pro' as const,
  poweredBy: true,
  referralUrl: 'https://orfesync.fr/?ref=x',
};

describe('e-mail du catalogue de dépôt', () => {
  it('logo, mosaïque, encadré gestion avec QR, pied OrfèSync', () => {
    const m = workshopEmail({
      ...base,
      gallery: ['https://app.orfesync.fr/api/p/1.jpg', 'https://app.orfesync.fr/api/p/2.jpg', 'https://app.orfesync.fr/api/p/3.jpg', 'https://app.orfesync.fr/api/p/4.jpg', 'http://evil.example/5.jpg'],
      secondary: { title: 'Gestion du dépôt', text: 'Pour indiquer une vente.', label: 'Gérer le dépôt', url: 'https://app.orfesync.fr/depot/jeton-gestion-1234567890', qrUrl: 'https://app.orfesync.fr/api/qr/jeton-gestion-1234567890.png', note: 'Lien personnel.' },
    });
    expect(m.html).toContain(`src="${base.workshop.logoUrl}"`);
    expect(m.html.match(/api\/p\/\d\.jpg/g)).toHaveLength(4);
    expect(m.html).not.toContain('evil.example');
    expect(m.html).toContain('Gérer le dépôt');
    expect(m.html).toContain('/api/qr/jeton-gestion-1234567890.png');
    expect(m.html).toContain('Propulsé par');
    expect(m.text).toContain('Gérer le dépôt : https://app.orfesync.fr/depot/jeton-gestion-1234567890');
  });

  it('sans logo : monogramme ; sans gestion : un seul bouton', () => {
    const m = workshopEmail({ ...base, workshop: { name: 'Atelier des Lices', logoUrl: 'javascript:alert(1)' } });
    expect(m.html).not.toContain('javascript:');
    expect(m.html).toContain('>AL<');
    expect(m.html).not.toContain('Gérer le dépôt');
  });
});
