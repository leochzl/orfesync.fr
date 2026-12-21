/** Texte riche minimal des sites (voir `RichText`) : découpage en blocs, sans HTML. */

export type TextBlock =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'list'; items: string[] };

export function textBlocks(input: string | undefined | null): TextBlock[] {
  if (!input) return [];
  const out: TextBlock[] = [];
  const chunks = input.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  for (const raw of chunks) {
    const chunk = raw.trim();
    if (!chunk) continue;
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.every((l) => /^[-•]\s+/.test(l))) {
      out.push({ kind: 'list', items: lines.map((l) => l.replace(/^[-•]\s+/, '')) });
      continue;
    }
    if (lines.length === 1 && /^##\s+/.test(lines[0]!)) {
      out.push({ kind: 'h', text: lines[0]!.replace(/^##\s+/, '') });
      continue;
    }
    if (lines.every((l) => /^>\s?/.test(l))) {
      out.push({ kind: 'quote', text: lines.map((l) => l.replace(/^>\s?/, '')).join(' ') });
      continue;
    }
    out.push({ kind: 'p', text: lines.join(' ') });
  }
  return out;
}

/** Premier paragraphe, coupé proprement (descriptions courtes, balises meta). */
export function excerpt(input: string | undefined | null, max = 160): string {
  const first = textBlocks(input).find((b) => b.kind === 'p' || b.kind === 'quote') as { text: string } | undefined;
  const t = first?.text ?? '';
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).trimEnd()}…`;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ecirc: 'ê', ocirc: 'ô', icirc: 'î', ucirc: 'û', laquo: '«', raquo: '»' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML (description Squarespace, page) → texte riche : paragraphes conservés, balises retirées. */
export function htmlToText(html: string | undefined | null): string {
  if (!html) return '';
  let s = html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, '')
    // Retour à la ligne dans un titre (« comment te procures-tu<br>tes matériaux ») : une espace, le titre reste un titre.
    .replace(/<(h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>/gi, (_m, tag: string, attrs: string, inner: string) => `<${tag}${attrs}>${inner.replace(/<br\s*\/?>/gi, ' ')}</${tag}>`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h[1-6][^>]*>/gi, '\n\n## ')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|li|ul|ol|blockquote|section|figure)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  s = decodeEntities(s)
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Intertitres vides, puces vides ; un « titre » de plus de 100 caractères est un paragraphe mis en forme
  return s.replace(/^##\s*$/gm, '').replace(/^-\s*$/gm, '').replace(/^##\s+(.{100,})$/gm, '$1').replace(/\n{3,}/g, '\n\n').trim();
}
