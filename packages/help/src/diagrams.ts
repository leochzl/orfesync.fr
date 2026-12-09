/**
 * Schémas des guides : du HTML léger, stylé par chaque app (`.help-flow`, `.help-map`),
 * lisible sur téléphone (les étapes passent à la verticale) et en accord avec le thème. Dans un guide : `::schema[id]`.
 */

type Step = { title: string; text?: string; tone?: 'ok' | 'warn' | 'muted' };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Suite d'étapes numérotées reliées par des flèches. */
function flow(label: string, steps: Step[], note?: string) {
  return `<figure class="help-flow" aria-label="${esc(label)}"><ol>${steps
    .map((s, i) => `<li${s.tone ? ` data-tone="${s.tone}"` : ''}><span class="help-flow-n">${i + 1}</span><strong>${esc(s.title)}</strong>${s.text ? `<span>${esc(s.text)}</span>` : ''}</li>`)
    .join('')}</ol>${note ? `<figcaption>${esc(note)}</figcaption>` : ''}</figure>`;
}

/** Trois blocs côte à côte (lieux, appareils) avec une légende par bloc. */
function map(label: string, blocks: { title: string; text: string; tone?: 'ok' | 'warn' | 'muted'; icon: string }[], links: string[], note?: string) {
  const parts: string[] = [];
  blocks.forEach((b, i) => {
    parts.push(`<div class="help-map-block"${b.tone ? ` data-tone="${b.tone}"` : ''}><span class="help-map-icon" aria-hidden="true">${ICON[b.icon] ?? ''}</span><strong>${esc(b.title)}</strong><span>${esc(b.text)}</span></div>`);
    if (links[i]) {
      const none = links[i]!.startsWith('✕ ');
      parts.push(`<div class="help-map-link"${none ? ' data-kind="none"' : ''}><span>${esc(none ? links[i]!.slice(2) : links[i]!)}</span></div>`);
    }
  });
  return `<figure class="help-map" aria-label="${esc(label)}"><div class="help-map-row">${parts.join('')}</div>${note ? `<figcaption>${esc(note)}</figcaption>` : ''}</figure>`;
}

const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON: Record<string, string> = {
  laptop: svg('<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M2 20h20"/>'),
  lock: svg('<rect x="4" y="11" width="16" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  cloud: svg('<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18Z"/>'),
  server: svg('<rect x="3" y="4" width="18" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/><path d="M7 7.5h.01M7 16.5h.01"/>'),
  tablet: svg('<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/>'),
  phone: svg('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2 2M15 8l2 2"/>'),
  paper: svg('<path d="M6 2h9l3 3v17H6z"/><path d="M9 9h6M9 13h6M9 17h4"/>'),
};

export const DIAGRAMS: Record<string, string> = {
  'ou-sont-les-donnees': map(
    'Où sont vos données',
    [
      { icon: 'server', title: 'Cloud OrfèSync (par défaut)', text: 'Sauvegarde et synchronisation entre vos appareils, sans rien configurer.', tone: 'ok' },
      { icon: 'cloud', title: 'Votre Drive', text: 'Google Drive, OneDrive ou Nextcloud : les sauvegardes vont dans un dossier « OrfèSync » à vous.' },
      { icon: 'laptop', title: 'Sur cet appareil', text: 'Rien ne sort de l’appareil. Vous exportez vous-même le fichier de sauvegarde.', tone: 'muted' },
    ],
    [],
    'Dans les trois cas, l’app fonctionne aussi sans réseau. Seules vos publications (vitrine, portail boutique, factures envoyées) passent par nos serveurs.',
  ),
  'vie-d-une-piece': flow('La vie d’une pièce', [
    { title: 'Achat', text: 'Vieux bijoux pesés, vendeur noté.' },
    { title: 'Fonte', text: 'Entrées, lingot, perte au feu.' },
    { title: 'Fabrication', text: 'Lot pesé, coût de revient.' },
    { title: 'Dépôt ou salon', text: 'La pièce part, étiquetée.' },
    { title: 'Vente', text: 'Facture ou ticket.' },
    { title: 'Livre de police', text: 'Chaque étape en métal précieux y est notée.', tone: 'ok' },
  ], 'Le stock ne se saisit jamais : il se calcule à partir de ces mouvements. Une erreur se corrige par un mouvement contraire.'),
  'cycle-depot': flow('Le cycle d’un dépôt', [
    { title: 'Bon de dépôt', text: 'Les pièces scannées, la commission, l’échéance.' },
    { title: 'Portail boutique', text: 'Un lien privé, sans compte.' },
    { title: 'Ventes déclarées', text: 'Par la boutique, ou par vous.' },
    { title: 'Relevé', text: 'Ventes, commission, montant à facturer.' },
    { title: 'Retour', text: 'Scan des pièces revenues, dépôt clôturé.', tone: 'ok' },
  ], 'Le lien du portail se retire d’un clic, et expire après la clôture du dépôt.'),
};

/** Remplace les paragraphes `::schema[id]` par le schéma (id inconnu : paragraphe retiré). */
export const injectDiagrams = (html: string) => html.replace(/<p>::schema\[([a-z0-9-]+)\]<\/p>/g, (_, id: string) => DIAGRAMS[id] ?? '');
