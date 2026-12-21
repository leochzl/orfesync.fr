/**
 * Texte riche → blocs. `textBlocks` (site-kit) ne reconnaît un intertitre « ## » que s'il forme un paragraphe à part ;
 * les textes repris d'un ancien site le collent souvent au paragraphe voisin, parfois coupé sur deux lignes.
 * On isole donc chaque intertitre (prolongé jusqu'à sa ponctuation finale) avant le découpage.
 */
import { textBlocks, type TextBlock } from '@orfesync/site-kit';

const ENDS = /[?!.:…»)]\s*$/;
const MAX_HEADING_LINES = 3;

export function normalizeRichText(input: string): string {
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!/^##\s/.test(line.trim())) {
      out.push(line);
      continue;
    }
    let heading = line.trim();
    let n = 1;
    while (!ENDS.test(heading) && n < MAX_HEADING_LINES && i + 1 < lines.length && lines[i + 1]!.trim() && !/^(##|>|[-•])\s?/.test(lines[i + 1]!.trim())) {
      heading += ` ${lines[++i]!.trim()}`;
      n++;
    }
    if (out.length && out[out.length - 1]!.trim()) out.push('');
    out.push(heading, '');
  }
  return out.join('\n');
}

const PLAIN = (l: string) => !!l.trim() && !/^(##|>|[-•])\s?/.test(l.trim());
const SENTENCE_END = /[.!?…:»)]\s*$/;

/**
 * Retours à la ligne forcés au milieu d'une phrase (mise en page d'un ancien site, calée sur une largeur d'écran) :
 * la ligne qui ne finit pas une phrase est recollée à la suivante, sinon le texte part en escalier sur mobile.
 */
export function unwrapLines(input: string): string {
  const lines = input.split('\n');
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev !== undefined && PLAIN(prev) && PLAIN(line) && !SENTENCE_END.test(prev)) out[out.length - 1] = `${prev.trimEnd()} ${line.trim()}`;
    else out.push(line);
  }
  return out.join('\n');
}

/** Typographie : guillemets droits appariés → “ ”, apostrophe droite entre lettres → ’. Le reste est intact. */
export function typo(input: string): string {
  return input.replace(/"([^"\n]+)"/g, '“$1”').replace(/(\p{L})'(?=\p{L})/gu, '$1’');
}

export function richBlocks(input: string | undefined | null): TextBlock[] {
  return input ? textBlocks(typo(unwrapLines(normalizeRichText(input)))) : [];
}
