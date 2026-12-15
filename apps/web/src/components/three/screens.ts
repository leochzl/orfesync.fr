/**
 * Écrans dessinés dans la scène 3D (portable et téléphone), d'après la mise en page de l'app OrfèSync
 * (docs/4_UI_UX.md : barre latérale groupée, Geist, Geist Mono pour poids, titres ‰ et montants).
 * Données : atelier fictif `src/demo-atelier.ts` (jamais un atelier réel).
 * Coordonnées logiques : portable 1200 × 760, téléphone 440 × 880 (le canvas est rendu ×2).
 */
import { DEMO } from '@/demo-atelier';

export interface Fonts { sans: string; mono: string }
type G = CanvasRenderingContext2D;

const INK = '#2a1418';
const SUB = '#5b4a47';
const MUTED = '#8a7773';
const LINE = '#eee5e1';
const BORDER = '#e2d7d2';
const GARNET = '#8a2a35';
const DEEP = '#5a1820';
const SOFT = '#faf3f1';
const SOFT2 = '#f4e6e4';
const OK = '#2f7a49';
const OK_SOFT = '#ecf7ef';
const OK_LINE = '#c4e3cd';
const WARN = '#9a6400';
const WARN_SOFT = '#fdf4e2';
const GOLD = '#d9a441';
const SILVER = '#c3c8cf';

// tracé manuel : roundRect() n'existe pas avant Safari / iPadOS 16
export const rr = (g: G, x: number, y: number, w: number, h: number, r = 0) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};
const box = (g: G, x: number, y: number, w: number, h: number, stroke = LINE, fill = '#fff') => {
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  g.strokeStyle = stroke; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
};
const text = (g: G, s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = 'left') => {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); g.textAlign = 'left';
};
const width = (g: G, s: string, font: string) => { g.font = font; return g.measureText(s).width; };

function tick(g: G, x: number, y: number, color: string, w = 2.2, s = 1) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * s, y + 5 * s); g.lineTo(x + 14 * s, y - 5 * s); g.stroke();
}

/** Monogramme OrfèSync au trait : un anneau qui forme le « O », une petite pierre sur le dessus. */
export function logo(g: G, x: number, y: number, s: number, color = GARNET) {
  const k = s / 32;
  g.save(); g.translate(x, y); g.scale(k, k);
  g.strokeStyle = color; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.arc(16, 18.5, 11, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(16, 2.5); g.lineTo(20, 6.5); g.lineTo(16, 10.5); g.lineTo(12, 6.5); g.closePath(); g.stroke();
  g.restore();
}

/** Pastille de métal + titre (« Ag 925 »), comme les badges de l'app. Renvoie la largeur. */
function metal(g: G, x: number, y: number, label: string, px: number, F: Fonts) {
  const au = label.startsWith('Au');
  const font = `500 ${px}px ${F.mono}`;
  const w = width(g, label, font) + px * 2.2;
  rr(g, x, y - px - 2, w, px + 7, (px + 7) / 2); g.fillStyle = au ? '#fbf1dc' : '#f0f1f4'; g.fill();
  g.fillStyle = au ? GOLD : SILVER; g.beginPath(); g.arc(x + px * 0.75, y - px / 2 + 1.5, px * 0.32, 0, 7); g.fill();
  text(g, label, x + px * 1.35, y + 0.5, font, au ? '#7a5714' : '#4d535c');
  return w;
}

/** Petit badge de statut. Renvoie sa largeur. */
function badge(g: G, x: number, y: number, label: string, fg: string, bg: string, px = 9, F?: Fonts) {
  const font = `500 ${px}px ${F?.sans ?? 'sans-serif'}`;
  const w = width(g, label, font) + px * 1.4;
  rr(g, x, y - px - 1, w, px + 6, 3); g.fillStyle = bg; g.fill();
  text(g, label, x + px * 0.7, y + 0.5, font, fg);
  return w;
}

/** Glyphes génériques au trait (barre latérale). */
function glyph(g: G, x: number, y: number, color: string, kind: number) {
  g.strokeStyle = color; g.lineWidth = 1.3; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  switch (kind % 6) {
    case 0: g.arc(x + 6, y + 6, 5, 0, 7); g.moveTo(x + 6, y + 3.5); g.lineTo(x + 6, y + 6); g.lineTo(x + 8, y + 7.5); break;
    case 1: g.arc(x + 6, y + 7, 4.5, 0, 7); g.moveTo(x + 4, y + 1); g.lineTo(x + 6, y + 2.6); g.lineTo(x + 8, y + 1); break;
    case 2: g.rect(x + 0.5, y + 2, 11, 9); g.moveTo(x + 0.5, y + 5); g.lineTo(x + 11.5, y + 5); break;
    case 3: g.moveTo(x + 2, y + 11); g.lineTo(x + 6, y + 1); g.lineTo(x + 10, y + 11); g.closePath(); break;
    case 4: g.rect(x + 1, y, 10, 12); g.moveTo(x + 3.5, y + 4); g.lineTo(x + 8.5, y + 4); g.moveTo(x + 3.5, y + 7); g.lineTo(x + 8.5, y + 7); break;
    default: g.arc(x + 4, y + 4, 2.4, 0, 7); g.moveTo(x, y + 12); g.quadraticCurveTo(x + 4, y + 6, x + 8, y + 12); break;
  }
  g.stroke();
}

const NAV: [string | null, [string, number][]][] = [
  [null, [['Ma journée', 0]]],
  ['ATELIER', [['Matières', 1], ['Achats', 2], ['Fontes', 3], ['Fabrication', 4]]],
  ['CATALOGUE', [['Modèles', 1], ['Pièces & stock', 2]]],
  ['VENTES', [['Commandes', 4], ['Clients', 5], ['Confiés', 2], ['Salons', 3], ['Boutique en ligne', 5], ['Factures', 4]]],
  ['ADMINISTRATIF', [['Registres', 4], ['Ma compta', 2], ['Ma vitrine', 1]]],
];

/** Coque commune du portable : barre latérale (menu de l'app), barre du haut. Zone utile : x 192 → 1180. */
function shell(g: G, F: Fonts, active: string, crumb?: string) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 760);
  g.fillStyle = '#fcfaf8'; g.fillRect(0, 0, 170, 760);
  g.fillStyle = LINE; g.fillRect(170, 0, 1, 760); g.fillRect(0, 45, 170, 1);
  logo(g, 14, 9, 26);
  text(g, 'Orfè', 47, 29, S(600, 16)); text(g, 'Sync', 47 + width(g, 'Orfè', S(600, 16)), 29, S(600, 16), GARNET);
  let ny = 56;
  NAV.forEach(([title, items], gi) => {
    if (gi) ny += 8;
    if (title) { text(g, title, 18, ny + 9, `500 8px ${F.mono}`, MUTED); ny += 14; }
    items.forEach(([label, kind]) => {
      const on = label === active;
      if (on) { g.fillStyle = SOFT2; g.fillRect(8, ny - 2, 153, 24); g.fillStyle = GARNET; g.fillRect(8, ny - 2, 2, 24); }
      glyph(g, 20, ny + 4.5, on ? GARNET : MUTED, kind);
      text(g, label, 40, ny + 14, S(on ? 500 : 400, 11.5), on ? DEEP : SUB);
      ny += 24;
    });
  });
  g.fillStyle = LINE; g.fillRect(0, 668, 170, 1);
  box(g, 8, 682, 153, 62, LINE);
  box(g, 16, 696, 30, 30, '#ecd3cf', SOFT2);
  text(g, DEMO.initials, 31, 715, S(600, 10.5), DEEP, 'center');
  text(g, DEMO.atelier, 54, 708, S(500, 10.5)); text(g, DEMO.city, 54, 722, S(400, 9), MUTED);

  // barre du haut
  g.fillStyle = LINE; g.fillRect(171, 45, 1029, 1);
  box(g, 192, 9, 330, 28, BORDER);
  g.strokeStyle = MUTED; g.lineWidth = 1.2; g.beginPath(); g.arc(207, 22, 4.5, 0, 7); g.moveTo(210.5, 25.5); g.lineTo(214, 29); g.stroke();
  text(g, 'Rechercher une pièce, une cliente, une réf.…', 222, 27, S(400, 10.5), MUTED);
  if (crumb) text(g, crumb, 540, 27, S(400, 10.5), MUTED);
  box(g, 900, 9, 122, 28, LINE); g.fillStyle = OK; g.beginPath(); g.arc(915, 23, 3, 0, 7); g.fill();
  text(g, 'Synchronisé', 925, 27, S(400, 9.5), MUTED);
  g.fillStyle = GARNET; g.fillRect(1029, 9, 90, 28); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(1032, 12, 22, 22);
  text(g, '+', 1043, 28, S(400, 15), '#fff', 'center'); text(g, 'Nouveau', 1061, 27.5, S(500, 10.5), '#fff');
  box(g, 1126, 9, 28, 28, LINE); box(g, 1158, 9, 28, 28, LINE);
  text(g, '?', 1140, 28, S(500, 12), SUB, 'center');
  g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.moveTo(1167, 28); g.lineTo(1177, 28); g.moveTo(1168, 28); g.quadraticCurveTo(1168, 16, 1172, 16); g.quadraticCurveTo(1176, 16, 1176, 28); g.stroke();
}

/** En-tête de page : petite ligne, titre, sous-titre. */
function head(g: G, F: Fonts, over: string, title: string, sub?: string) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  text(g, over, 192, 72, S(400, 10.5), SUB);
  text(g, title, 192, 100, S(600, 21));
  if (sub) text(g, sub, 192, 122, S(400, 11), SUB);
}

function button(g: G, F: Fonts, x: number, y: number, label: string, kind: 'fill' | 'outline' = 'fill', h = 28) {
  const font = `500 10.5px ${F.sans}`;
  const w = width(g, label, font) + 26;
  if (kind === 'fill') { g.fillStyle = GARNET; g.fillRect(x - w, y, w, h); } else box(g, x - w, y, w, h, BORDER);
  text(g, label, x - w / 2, y + h / 2 + 4, font, kind === 'fill' ? '#fff' : INK, 'center');
  return w;
}

// ———————————————————————————————————————————————————————————— Portable (1200 × 760)

/** Station 0 : « Ma journée » de l'atelier. */
export function drawJourneeScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const T = DEMO.today;
  shell(g, F, 'Ma journée');
  head(g, F, DEMO.dayLabel, `Bonjour ${DEMO.firstName}`, `3 commandes à avancer · ${T.fair.name} ${T.fair.date}`);
  // cours d'exemple
  box(g, 880, 84, 300, 40, '#efdcbf', '#fffaf1');
  text(g, 'COURS DU JOUR', 894, 100, M(8), WARN);
  text(g, `Au fin ${DEMO.prices.gold.toFixed(2).replace('.', ',')} €/g`, 894, 116, M(10.5), INK);
  text(g, `Ag fin ${DEMO.prices.silver.toFixed(2).replace('.', ',')} €/g`, 1040, 116, M(10.5), INK);

  const cw = 318, ch = 182, gap = 17, x0 = 192, y0 = 146;
  const card = (i: number, title: string, n: string, tone: string, draw: (x: number, y: number) => void) => {
    const x = x0 + (i % 3) * (cw + gap), y = y0 + Math.floor(i / 3) * (ch + gap);
    box(g, x, y, cw, ch, BORDER);
    text(g, title, x + 16, y + 26, S(600, 12));
    if (n) { const w = width(g, n, S(600, 9)) + 12; rr(g, x + cw - 16 - w, y + 14, w, 16, 8); g.fillStyle = tone; g.fill(); text(g, n, x + cw - 16 - w / 2, y + 25.5, S(600, 9), '#fff', 'center'); }
    draw(x + 16, y + 44);
  };
  card(0, 'Commandes à avancer', '3', GARNET, (x, y) => {
    T.orders.forEach((o, i) => {
      const yy = y + i * 42;
      if (i) { g.fillStyle = LINE; g.fillRect(x, yy - 8, cw - 32, 1); }
      text(g, o.what, x, yy + 8, S(500, 10.5));
      text(g, `${o.client} · ${o.step}`, x, yy + 23, S(400, 9.5), MUTED);
      text(g, o.due, x + cw - 32, yy + 8, S(500, 9.5), o.due === 'aujourd’hui' ? GARNET : SUB, 'right');
    });
  });
  card(1, 'Dépôts à échéance', '1', WARN, (x, y) => {
    text(g, `${T.deposit.shop} · ${T.deposit.city}`, x, y + 10, S(500, 12));
    text(g, `${T.deposit.pieces} pièces · échéance ${T.deposit.due}`, x, y + 28, S(400, 10), MUTED);
    rr(g, x, y + 44, cw - 32, 6, 3); g.fillStyle = SOFT2; g.fill(); rr(g, x, y + 44, (cw - 32) * 0.8, 6, 3); g.fillStyle = '#d9a441'; g.fill();
    text(g, '5 vendues déclarées sur le portail', x, y + 72, S(400, 10), SUB);
    box(g, x, y + 92, 150, 26, BORDER); text(g, 'Demander le relevé', x + 75, y + 109, S(500, 10), INK, 'center');
  });
  card(2, 'Factures impayées', String(T.unpaid.count), '#c2413a', (x, y) => {
    text(g, T.unpaid.total, x, y + 22, M(24, 500), INK);
    text(g, 'Fact. 2026-114 · Boutique Ruelle · 21 j', x, y + 48, S(400, 10), SUB);
    text(g, 'Fact. 2026-116 · Claire D. · acompte', x, y + 66, S(400, 10), SUB);
    box(g, x, y + 92, 96, 26, BORDER); text(g, 'Relancer', x + 48, y + 109, S(500, 10), INK, 'center');
  });
  card(3, 'Salon à venir', '', GARNET, (x, y) => {
    text(g, T.fair.name, x, y + 10, S(500, 12));
    text(g, `${T.fair.date} · ${T.fair.pieces} pièces prévues`, x, y + 28, S(400, 10), MUTED);
    text(g, 'Caisse prête hors ligne · fond de caisse 80 €', x, y + 56, S(400, 10), SUB);
    g.fillStyle = GARNET; g.fillRect(x, y + 92, 120, 26); text(g, 'Préparer le lot', x + 60, y + 109, S(500, 10), '#fff', 'center');
  });
  card(4, 'Alerte stock matière', '!', WARN, (x, y) => {
    metal(g, x, y + 12, 'Ag 925', 10, F);
    text(g, T.lowStock.item, x + 70, y + 12, S(500, 11));
    text(g, `${T.lowStock.left} restants · seuil 40 g`, x, y + 34, S(400, 10), MUTED);
    rr(g, x, y + 48, cw - 32, 6, 3); g.fillStyle = SOFT2; g.fill(); rr(g, x, y + 48, (cw - 32) * 0.22, 6, 3); g.fillStyle = '#c2413a'; g.fill();
    text(g, 'Lingot F-12 disponible : 2,92 g', x, y + 76, S(400, 10), SUB);
  });
  card(5, 'Déclaration du mois', '', GARNET, (x, y) => {
    text(g, `Chiffre d’affaires de ${T.urssaf.month}`, x, y + 10, S(400, 10), MUTED);
    text(g, 'Ventes', x, y + 34, S(400, 11)); text(g, T.urssaf.sales, x + cw - 32, y + 34, M(11.5), INK, 'right');
    text(g, 'Prestations', x, y + 56, S(400, 11)); text(g, T.urssaf.services, x + cw - 32, y + 56, M(11.5), INK, 'right');
    g.fillStyle = LINE; g.fillRect(x, y + 68, cw - 32, 1);
    text(g, 'Montants à reporter sur votre espace URSSAF', x, y + 90, S(400, 9.5), MUTED);
  });
  // bandeau livre de police
  const by = y0 + 2 * (ch + gap) + 2;
  box(g, 192, by, 988, 36, '#ecd3cf', SOFT);
  logo(g, 204, by + 7, 22);
  text(g, 'Livre de police : 3 lignes ajoutées aujourd’hui, toutes seules', 236, by + 22.5, S(500, 11), DEEP);
  text(g, 'Chaîne vérifiée · export PDF / CSV', 1166, by + 22.5, S(400, 10), MUTED, 'right');
}

/** Station 3 : un lot de fabrication. */
export function drawBatchScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const B = DEMO.batch;
  shell(g, F, 'Fabrication', `Fabrication › ${B.ref}`);
  head(g, F, `${B.ref} · collection ${B.collection}`, `${B.model} · 6 pièces`, 'Une pesée pour tout le lot : la matière réelle, pas une estimation.');
  badge(g, 192 + width(g, `${B.model} · 6 pièces`, S(600, 21)) + 12, 98, 'En cours', DEEP, SOFT2, 10, F);
  button(g, F, 1180, 92, 'Terminer le lot → 6 pièces en stock');

  // déclinaisons
  const L = 192, LW = 620;
  text(g, 'Déclinaisons', L, 164, S(600, 12.5));
  box(g, L, 176, LW, 34 + B.sizes.length * 38, BORDER);
  g.fillStyle = '#fcfaf8'; g.fillRect(L + 1, 177, LW - 2, 32);
  ['Taille', 'Quantité', 'Poids de référence', 'Étiquette'].forEach((h, i) => text(g, h, L + 16 + [0, 120, 260, 470][i]!, 198, S(500, 9.5), MUTED));
  B.sizes.forEach(([t, q], i) => {
    const y = 210 + i * 38;
    g.fillStyle = LINE; g.fillRect(L + 1, y, LW - 2, 1);
    text(g, t, L + 16, y + 24, M(12), INK);
    text(g, `× ${q}`, L + 136, y + 24, M(12), INK);
    text(g, `${(5.9 + i * 0.25).toFixed(2).replace('.', ',')} g`, L + 276, y + 24, M(11.5), SUB);
    const done = i < 3;
    if (done) { tick(g, L + 486, y + 20, OK, 2, 0.8); text(g, 'Imprimée', L + 504, y + 24, S(400, 10), OK); }
    else text(g, 'À imprimer', L + 486, y + 24, S(400, 10), MUTED);
  });
  // étapes
  const sy = 210 + B.sizes.length * 38 + 40;
  text(g, 'Étapes', L, sy, S(600, 12.5));
  const steps = ['Matière sortie', 'Mise en forme', 'Martelage', 'Polissage', 'Étiquettes'];
  steps.forEach((s, i) => {
    const x = L + i * 124, y = sy + 16, done = i < 3, cur = i === 3;
    box(g, x, y, 116, 52, cur ? GARNET : BORDER, done ? OK_SOFT : cur ? SOFT : '#fff');
    if (done) tick(g, x + 12, y + 20, OK, 2, 0.8);
    else { g.strokeStyle = cur ? GARNET : MUTED; g.lineWidth = 1.4; g.beginPath(); g.arc(x + 18, y + 18, 5, 0, 7); g.stroke(); }
    text(g, s, x + 12, y + 42, S(500, 10), done ? OK : cur ? DEEP : SUB);
  });

  // colonne de droite : matière, temps, coût
  const R = 840, RW = 340;
  const kpi = (y: number, label: string, value: string, sub: string, gold = false) => {
    box(g, R, y, RW, 96, gold ? '#efdcbf' : BORDER, gold ? '#fffaf1' : '#fff');
    text(g, label, R + 18, y + 26, S(500, 10.5), gold ? WARN : MUTED);
    text(g, value, R + 18, y + 62, M(26), INK);
    text(g, sub, R + 18, y + 82, S(400, 10), SUB);
  };
  box(g, R, 150, RW, 108, '#ecd3cf', SOFT);
  text(g, 'MATIÈRE PESÉE', R + 18, 174, M(9), DEEP);
  text(g, B.used, R + 18, 214, M(30), INK);
  metal(g, R + 18 + width(g, B.used, M(30)) + 14, 210, 'Ag 925', 11, F);
  text(g, `sortie du ${B.metal.split('· ')[1]} · stock recalculé`, R + 18, 240, S(400, 10.5), SUB);
  kpi(274, 'Temps passé', B.time, 'chronomètre ou saisie, au choix');
  kpi(386, 'Coût de revient unitaire', B.unitCost, 'matière au cours + fournitures + temps + frais', true);
  text(g, 'Refaire ce modèle = relancer ce lot.', R, 520, S(400, 10.5), MUTED);
}

/** Station 4 : coût de revient et prix calculé au cours du métal. */
export function drawPriceScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const P = DEMO.price;
  shell(g, F, 'Modèles', 'Modèles › Jonc martelé');
  head(g, F, 'Prix calculé au cours du métal', P.model, 'Matière (cours du jour ou prix d’achat) + fournitures + temps + frais.');
  // alerte de cours
  box(g, 192, 140, 988, 40, '#efdcbf', WARN_SOFT);
  g.fillStyle = GOLD; g.beginPath(); g.arc(212, 160, 7, 0, 7); g.fill(); text(g, '!', 212, 164, S(700, 10), '#fff', 'center');
  text(g, P.alert, 228, 164.5, S(500, 11), '#6b4a10');
  text(g, 'Voir les modèles', 1166, 164.5, S(500, 10.5), GARNET, 'right');

  // décomposition
  const L = 192, LW = 560;
  text(g, 'Coût de revient', L, 216, S(600, 12.5));
  box(g, L, 228, LW, 4 * 54 + 64, BORDER);
  const vals = [6.99, 0.8, 24, 2.5];
  P.rows.forEach(([k, v], i) => {
    const y = 228 + i * 54;
    if (i) { g.fillStyle = LINE; g.fillRect(L + 1, y, LW - 2, 1); }
    text(g, k, L + 18, y + 24, S(400, 11.5));
    text(g, v, L + LW - 18, y + 24, M(12), INK, 'right');
    rr(g, L + 18, y + 34, LW - 36, 5, 2.5); g.fillStyle = SOFT2; g.fill();
    rr(g, L + 18, y + 34, (LW - 36) * (vals[i]! / 34.29), 5, 2.5); g.fillStyle = i === 0 ? GOLD : GARNET; g.fill();
  });
  const ty = 228 + 4 * 54;
  g.fillStyle = SOFT; g.fillRect(L + 1, ty, LW - 2, 63);
  g.fillStyle = BORDER; g.fillRect(L + 1, ty, LW - 2, 1);
  text(g, 'Coût de revient', L + 18, ty + 38, S(600, 13));
  text(g, P.cost, L + LW - 18, ty + 39, M(18), INK, 'right');

  // prix
  const R = 776, RW = 404;
  text(g, 'Prix conseillés', R, 216, S(600, 12.5));
  const price = (y: number, label: string, coef: string, value: string, strong: boolean) => {
    box(g, R, y, RW, 116, strong ? GARNET : BORDER, strong ? GARNET : '#fff');
    text(g, label, R + 20, y + 30, S(500, 11.5), strong ? 'rgba(255,255,255,.8)' : MUTED);
    text(g, `coefficient ${coef}`, R + RW - 20, y + 30, M(10.5), strong ? 'rgba(255,255,255,.8)' : MUTED, 'right');
    text(g, value, R + 20, y + 86, M(40), strong ? '#fff' : INK);
    text(g, 'arrondi', R + RW - 20, y + 86, S(400, 10), strong ? 'rgba(255,255,255,.7)' : MUTED, 'right');
  };
  price(228, 'Prix pro (boutiques)', P.pro.coef, P.pro.value, false);
  price(358, 'Prix public', P.retail.coef, P.retail.value, true);
  // mini courbe du cours
  const cy = 504;
  text(g, 'Cours de l’argent · 30 jours (exemple)', R, cy, S(400, 10.5), MUTED);
  g.strokeStyle = GARNET; g.lineWidth = 1.6; g.beginPath();
  for (let i = 0; i <= 30; i++) { const x = R + (i / 30) * RW, y = cy + 54 - (Math.sin(i * 0.45) * 10 + i * 0.9 + Math.cos(i * 1.7) * 3); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  g.fillStyle = LINE; g.fillRect(R, cy + 70, RW, 1);
}

/** Station 6 : un dépôt chez une boutique. */
export function drawDepositScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const D = DEMO.deposit;
  shell(g, F, 'Confiés', `Confiés › ${D.ref}`);
  head(g, F, D.ref, `${D.shop} · ${D.city}`);
  let cx = 192;
  [`depuis le ${D.since}`, `échéance ${D.due}`, `commission ${D.commission}`, `valeur publique ${D.value}`].forEach((c) => {
    const w = width(g, c, S(400, 10.5)) + 22;
    rr(g, cx, 112, w, 22, 11); g.fillStyle = SOFT; g.fill(); text(g, c, cx + 11, 127, S(400, 10.5), SUB); cx += w + 8;
  });
  button(g, F, 1180, 92, 'Bon de dépôt (PDF)', 'outline');

  const L = 192, LW = 660;
  box(g, L, 156, LW, 34 + D.pieces.length * 52, BORDER);
  g.fillStyle = '#fcfaf8'; g.fillRect(L + 1, 157, LW - 2, 32);
  ['Réf.', 'Pièce', 'Métal', 'Prix public', 'État'].forEach((h, i) => text(g, h, L + [16, 100, 330, 440, 548][i]!, 178, S(500, 9.5), MUTED));
  D.pieces.forEach((p, i) => {
    const y = 190 + i * 52;
    g.fillStyle = LINE; g.fillRect(L + 1, y, LW - 2, 1);
    text(g, p.ref, L + 16, y + 31, M(10.5), SUB);
    box(g, L + 100, y + 10, 32, 32, LINE, SOFT);
    g.strokeStyle = '#c9b2ad'; g.lineWidth = 1.4; g.beginPath(); g.arc(L + 116, y + 27, 8, 0, 7); g.stroke();
    text(g, p.what, L + 144, y + 31, S(500, 11));
    metal(g, L + 330, y + 30, p.metal, 9.5, F);
    text(g, p.price, L + 440, y + 31, M(11.5), INK);
    if (p.state === 'sold') badge(g, L + 548, y + 30, 'Vendue', OK, OK_SOFT, 9.5, F);
    else badge(g, L + 548, y + 30, 'En boutique', SUB, '#f3efed', 9.5, F);
  });

  // portail boutique
  const R = 876, RW = 304;
  box(g, R, 156, RW, 214, '#ecd3cf', SOFT);
  text(g, 'PORTAIL BOUTIQUE', R + 18, 182, M(9), DEEP);
  text(g, 'La boutique voit ses pièces', R + 18, 210, S(600, 13));
  text(g, 'et déclare une vente en un clic,', R + 18, 228, S(400, 11), SUB);
  text(g, 'sans créer de compte.', R + 18, 245, S(400, 11), SUB);
  box(g, R + 18, 264, RW - 36, 30, BORDER);
  text(g, 'orfesync.fr/depot/••••••••', R + 30, 283, M(10), SUB);
  g.fillStyle = OK; g.beginPath(); g.arc(R + 24, 320, 3.5, 0, 7); g.fill();
  text(g, 'Lien actif jusqu’au 3 mars 2027', R + 34, 324, S(400, 10.5), OK);
  text(g, 'Retirer le lien', R + 18, 352, S(500, 10.5), GARNET);

  box(g, R, 386, RW, 150, BORDER);
  text(g, 'Relevé', R + 18, 412, S(600, 12.5));
  text(g, `${D.sold} pièces vendues`, R + 18, 440, S(400, 11), SUB); text(g, '423,00 €', R + RW - 18, 440, M(11.5), INK, 'right');
  text(g, `Commission ${D.commission}`, R + 18, 462, S(400, 11), SUB); text(g, '− 126,90 €', R + RW - 18, 462, M(11.5), SUB, 'right');
  g.fillStyle = LINE; g.fillRect(R + 18, 474, RW - 36, 1);
  text(g, 'À facturer', R + 18, 498, S(600, 11.5)); text(g, '296,10 €', R + RW - 18, 498, M(13), INK, 'right');
  text(g, 'Facture B2B préparée à la validation', R + 18, 522, S(400, 9.5), MUTED);
}

/** Station 7 : le livre de police. */
export function drawRegistryScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  shell(g, F, 'Registres', 'Registres › Livre de police');
  head(g, F, 'Registres', 'Livre de police 2026', 'Chaque achat, vente, fonte ou réception de métal précieux y entre tout seul.');
  button(g, F, 1180, 92, 'Exporter (PDF, CSV)', 'outline');
  let cx = 192;
  ['Non modifiable', 'Correction = contre-écriture', 'Lignes chaînées et horodatées'].forEach((c) => {
    const w = width(g, c, S(500, 10)) + 22;
    rr(g, cx, 136, w, 22, 11); g.fillStyle = SOFT2; g.fill(); text(g, c, cx + 11, 151, S(500, 10), DEEP); cx += w + 8;
  });

  const L = 192, W = 988;
  const cols: [string, number][] = [['N°', 0], ['Date', 78], ['Nature', 132], ['Désignation', 200], ['Métal', 408], ['Poids', 484], ['Vendeur / acheteur', 560], ['Pièce', 712], ['Prix', 906]];
  box(g, L, 176, W, 36 + DEMO.registry.length * 50, BORDER);
  g.fillStyle = '#fcfaf8'; g.fillRect(L + 1, 177, W - 2, 34);
  cols.forEach(([h, x]) => text(g, h, L + 14 + x, 199, S(500, 9.5), MUTED, h === 'Prix' ? 'left' : 'left'));
  DEMO.registry.forEach((r, i) => {
    const y = 212 + i * 50;
    if (i < 3) { g.fillStyle = SOFT; g.fillRect(L + 1, y, W - 2, 50); }
    g.fillStyle = LINE; g.fillRect(L + 1, y, W - 2, 1);
    const yy = y + 30;
    text(g, r.n, L + 14, yy, M(10.5), SUB);
    text(g, r.date, L + 92, yy, M(10.5), SUB);
    const kc = r.kind === 'Achat' ? GARNET : r.kind === 'Vente' ? OK : WARN;
    badge(g, L + 146, yy, r.kind, kc, r.kind === 'Achat' ? SOFT2 : r.kind === 'Vente' ? OK_SOFT : WARN_SOFT, 9.5, F);
    text(g, r.what, L + 214, yy, S(500, 10.5));
    metal(g, L + 422, yy, r.metal, 9, F);
    text(g, r.grams, L + 498, yy, M(10.5), INK);
    text(g, r.who, L + 574, yy, S(400, 10.5), SUB);
    text(g, r.idDoc, L + 726, yy, M(9.5), MUTED);
    text(g, r.price, L + W - 14, yy, M(10.5), INK, 'right');
    if (i < 3) text(g, 'auto', L + 856, yy, S(500, 9), GARNET);
  });
  const fy = 212 + DEMO.registry.length * 50 + 24;
  tick(g, L + 2, fy, OK, 2, 0.8);
  text(g, 'Chaîne d’empreintes vérifiée · 88 lignes · aucune ligne modifiée', L + 20, fy + 4, S(500, 10.5), OK);
  text(g, 'Format à faire valider par votre bureau de garantie', L + W, fy + 4, S(400, 10), MUTED, 'right');
}

/** Station 10 : Boutique en ligne (échanges par fichiers, docs/11_ESHOP.md). */
export function drawEshopScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const E = DEMO.eshop;
  shell(g, F, 'Boutique en ligne', 'Ventes › Boutique en ligne');
  head(g, F, `${E.platform} · module facultatif`, 'Boutique en ligne', 'Une seule pièce, un seul stock : à l’atelier, en dépôt, au salon ou vendue en ligne.');

  // deux cartes : ventes en ligne → OrfèSync, OrfèSync → boutique
  const card = (x: number, over: string, title: string, sub: string, cta: string, fill: boolean) => {
    box(g, x, 140, 486, 118, BORDER);
    text(g, over, x + 18, 164, M(9), GARNET);
    text(g, title, x + 18, 190, S(600, 15));
    text(g, sub, x + 18, 210, S(400, 10.5), SUB);
    const w = width(g, cta, S(500, 10.5)) + 28;
    if (fill) { g.fillStyle = GARNET; g.fillRect(x + 18, 222, w, 26); } else box(g, x + 18, 222, w, 26, BORDER);
    text(g, cta, x + 18 + w / 2, 239, S(500, 10.5), fill ? '#fff' : INK, 'center');
    text(g, 'Où cliquer ?', x + 486 - 18, 239, S(400, 10), MUTED, 'right');
  };
  card(192, `1 · VENTES EN LIGNE → ORFÈSYNC`, `Dernier import : ${E.lastImport}`, `${E.orders} commandes · pièces sorties du stock · livre de police à jour`, 'Importer les commandes', true);
  card(694, `2 · ORFÈSYNC → ${E.platform.toUpperCase()}`, `${E.online} modèles en ligne · ${E.toSend} à envoyer`, 'Prix et pièces disponibles repris de vos fiches', `Fichier produits ${E.platform}`, false);

  // onglets + tableau des produits
  text(g, 'Produits', 192, 292, S(600, 12)); g.fillStyle = GARNET; g.fillRect(192, 300, 52, 2);
  text(g, 'Ventes en ligne', 268, 292, S(400, 12), MUTED);
  let fx = 1180;
  ['Hors ligne', 'À ajouter', 'À mettre à jour', 'Tous'].forEach((f, i) => {
    const w = width(g, f, S(500, 9.5)) + 20; fx -= w;
    rr(g, fx, 278, w, 20, 10); g.fillStyle = i === 3 ? SOFT2 : '#fff'; g.fill();
    g.strokeStyle = i === 3 ? '#ecd3cf' : BORDER; g.lineWidth = 1; g.stroke();
    text(g, f, fx + w / 2, 291.5, S(500, 9.5), i === 3 ? DEEP : SUB, 'center'); fx -= 6;
  });
  const L = 192, W = 988, top = 312;
  box(g, L, top, W, 34 + E.products.length * 44, BORDER);
  g.fillStyle = '#fcfaf8'; g.fillRect(L + 1, top + 1, W - 2, 32);
  ([['Modèle', 0], ['Déclinaison', 330], ['Prix public', 470], ['Disponibles', 600], ['État', 730], ['En ligne', 900]] as [string, number][]).forEach(([h, x]) => text(g, h, L + 16 + x, top + 21, S(500, 9.5), MUTED));
  const STATE = { ok: ['À jour', OK, OK_SOFT], update: ['À mettre à jour', WARN, WARN_SOFT], add: ['À ajouter', GARNET, SOFT2], off: ['Hors ligne', MUTED, '#f3efed'] } as const;
  E.products.forEach((p, i) => {
    const y = top + 34 + i * 44, yy = y + 27;
    g.fillStyle = LINE; g.fillRect(L + 1, y, W - 2, 1);
    text(g, p.model, L + 16, yy, S(500, 11));
    text(g, p.variant, L + 346, yy, M(10.5), SUB);
    text(g, p.price, L + 486, yy, M(10.5), INK);
    text(g, String(p.left), L + 616, yy, M(10.5), p.left ? INK : MUTED);
    const [label, fg, bg] = STATE[p.state];
    badge(g, L + 746, yy, label, fg, bg, 9.5, F);
    // interrupteur
    const on = p.state !== 'off';
    rr(g, L + 916, yy - 12, 30, 16, 8); g.fillStyle = on ? GARNET : '#e6ddd9'; g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(L + 916 + (on ? 22 : 8), yy - 4, 6, 0, 7); g.fill();
  });
  const fy = top + 34 + E.products.length * 44 + 28;
  tick(g, L + 2, fy - 4, OK, 2, 0.8);
  text(g, `Ventes en ligne de décembre : ${E.month.count} · ${E.month.total} · comptées dans vos recettes`, L + 20, fy, S(500, 10.5), OK);
  text(g, 'Rythme conseillé : chaque semaine et après chaque salon', L + W, fy, S(400, 10), MUTED, 'right');
}

// ———————————————————————————————————————————————————————————— Téléphone (440 × 880)

function phoneHeader(g: G, F: Fonts, title: string, right?: string) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 440, 880);
  logo(g, 22, 50, 30);
  text(g, title, 64, 74, S(600, 20));
  if (right) text(g, right, 418, 74, S(400, 13.5), MUTED, 'right');
  g.fillStyle = LINE; g.fillRect(0, 100, 440, 1);
}

/** Station 1 : achat de vieux bijoux à un particulier. */
export function drawPurchaseScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const P = DEMO.purchase;
  phoneHeader(g, F, 'Achats', DEMO.dayShort);
  text(g, 'Achat à un particulier', 24, 146, S(600, 21));
  // étapes
  ['Vendeur', 'Pesée', 'Paiement'].forEach((s, i) => {
    const x = 24 + i * 134;
    rr(g, x, 164, 126, 6, 3); g.fillStyle = i < 2 ? GARNET : SOFT2; g.fill();
    text(g, `${i + 1}. ${s}`, x, 192, S(500, 12.5), i < 2 ? DEEP : MUTED);
  });
  box(g, 24, 210, 392, 84, BORDER);
  text(g, P.seller, 42, 242, S(600, 16));
  text(g, P.id, 42, 266, M(12.5), SUB);
  g.fillStyle = OK; g.beginPath(); g.arc(380, 252, 14, 0, 7); g.fill(); tick(g, 373, 252, '#fff', 2.2, 1);
  text(g, 'pièce photographiée', 42, 284, S(400, 11.5), OK);
  P.lines.forEach((l, i) => {
    const y = 312 + i * 76;
    box(g, 24, y, 392, 66, BORDER);
    text(g, l.what, 42, y + 28, S(500, 14.5));
    metal(g, 42, y + 52, l.metal, 11, F);
    text(g, l.grams, 398, y + 28, M(14), INK, 'right');
    text(g, l.price, 398, y + 52, M(12), SUB, 'right');
  });
  const ty = 312 + P.lines.length * 76 + 8;
  box(g, 24, ty, 392, 104, '#ecd3cf', SOFT);
  text(g, 'PESÉE TOTALE', 42, ty + 28, M(10.5), DEEP);
  text(g, P.weight, 42, ty + 72, M(34), INK);
  text(g, P.total, 398, ty + 52, M(20), INK, 'right');
  text(g, P.payment, 398, ty + 76, S(400, 12), SUB, 'right');
  g.fillStyle = GARNET; g.fillRect(24, ty + 124, 392, 52);
  text(g, 'Enregistrer · livre de police', 220, ty + 156, S(600, 15), '#fff', 'center');
}

/** Station 2 : fonte n° 12. */
export function drawMeltScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const Fo = DEMO.melt;
  phoneHeader(g, F, 'Fontes', DEMO.dayShort);
  text(g, `Fonte n° ${Fo.number}`, 24, 146, S(600, 22));
  metal(g, 24 + width(g, `Fonte n° ${Fo.number}`, S(600, 22)) + 12, 144, 'Ag 925', 12, F);
  text(g, 'ENTRÉES', 24, 186, M(10.5), MUTED);
  Fo.inputs.forEach((l, i) => {
    const y = 198 + i * 62;
    box(g, 24, y, 392, 54, BORDER);
    text(g, l.what, 40, y + 33, S(500, 13));
    text(g, l.grams, 400, y + 33, M(13.5), INK, 'right');
  });
  const ty = 198 + Fo.inputs.length * 62;
  text(g, 'Total entré', 40, ty + 24, S(500, 13), SUB); text(g, Fo.totalIn, 400, ty + 24, M(14), INK, 'right');
  // flèche
  g.strokeStyle = GARNET; g.lineWidth = 2; g.beginPath(); g.moveTo(220, ty + 40); g.lineTo(220, ty + 70); g.moveTo(212, ty + 62); g.lineTo(220, ty + 70); g.lineTo(228, ty + 62); g.stroke();
  text(g, 'SORTIE', 24, ty + 98, M(10.5), MUTED);
  box(g, 24, ty + 110, 392, 90, '#ecd3cf', SOFT);
  text(g, `${Fo.output.what} · ${Fo.output.metal}`, 42, ty + 142, S(600, 15));
  text(g, Fo.output.grams, 42, ty + 184, M(30), INK);
  box(g, 24, ty + 216, 392, 74, '#efdcbf', WARN_SOFT);
  text(g, 'Perte au feu', 42, ty + 246, S(600, 14), '#6b4a10');
  text(g, 'calculée', 42, ty + 270, S(400, 12), WARN);
  text(g, Fo.loss.grams, 398, ty + 250, M(18), INK, 'right');
  text(g, Fo.loss.pct, 398, ty + 274, M(12.5), WARN, 'right');
  g.fillStyle = GARNET; g.fillRect(24, ty + 310, 392, 52);
  text(g, 'Clôturer la fonte', 220, ty + 342, S(600, 15), '#fff', 'center');
}

/** Station 5 : inventaire de retour de dépôt, en scannant les étiquettes. */
export function drawInventoryScreen(g: G, F: Fonts) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const D = DEMO.deposit;
  phoneHeader(g, F, 'Scanner', D.ref.replace('Dépôt ', ''));
  text(g, 'Retour de dépôt', 24, 144, S(600, 21));
  text(g, `${D.shop} · ${D.city}`, 24, 168, S(400, 13.5), MUTED);
  // viseur
  g.fillStyle = '#2a1418'; g.fillRect(24, 186, 392, 190);
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  const c = (x: number, y: number, dx: number, dy: number) => { g.beginPath(); g.moveTo(x, y + dy * 22); g.lineTo(x, y); g.lineTo(x + dx * 22, y); g.stroke(); };
  c(150, 220, 1, 1); c(290, 220, -1, 1); c(150, 342, 1, -1); c(290, 342, -1, -1);
  drawQr(g, 178, 238, 84, 7, '#ffffff', '#2a1418');
  g.fillStyle = 'rgba(217,164,65,.9)'; g.fillRect(150, 280, 140, 2);
  // progression
  text(g, `${D.scanned} / ${D.total} scannées`, 24, 410, S(600, 15));
  rr(g, 24, 422, 392, 8, 4); g.fillStyle = SOFT2; g.fill();
  rr(g, 24, 422, 392 * (D.scanned / D.total), 8, 4); g.fillStyle = GARNET; g.fill();
  D.pieces.slice(0, 5).forEach((p, i) => {
    const y = 446 + i * 64, ok = p.state === 'here';
    box(g, 24, y, 392, 56, ok ? OK_LINE : BORDER, ok ? '#f6fcf8' : '#fff');
    text(g, p.ref, 40, y + 24, M(11.5), SUB);
    text(g, p.what, 40, y + 44, S(500, 13));
    if (ok) { g.fillStyle = OK; g.beginPath(); g.arc(388, y + 28, 13, 0, 7); g.fill(); tick(g, 382, y + 28, '#fff', 2, 0.9); }
    else badge(g, 330, y + 33, 'Vendue', OK, OK_SOFT, 11, F);
  });
  box(g, 24, 776, 392, 56, '#efdcbf', WARN_SOFT);
  text(g, '3 non scannées : 2 vendues, 1 à chercher', 40, 810, S(500, 13), '#6b4a10');
}

/**
 * Une photo de la bague « Lices » (argent, grenat) prise au téléphone : 4 angles.
 * Fond crème en dégradé (fond photo courbé), ombre douce, reflet sur l'anneau.
 */
export function drawJewelPhoto(g: G, x: number, y: number, w: number, h: number, angle: number) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const bg = g.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, '#f7f1ea'); bg.addColorStop(0.62, '#efe5d8'); bg.addColorStop(1, '#e6d8c6');
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  const s = Math.min(w, h);
  // 0 face · 1 trois-quarts · 2 dessus · 3 gros plan sur la pierre
  const k = angle % 4;
  const cx = x + w / 2, cy = y + h * (k === 2 ? 0.5 : 0.56);
  const R = s * (k === 3 ? 0.62 : 0.3), squash = [1, 0.55, 0.92, 0.5][k]!, tilt = [0, -0.35, 0, 0.18][k]!;
  // ombre portée
  if (k !== 2) {
    const sh = g.createRadialGradient(cx, cy + R * 1.02, 0, cx, cy + R * 1.02, R * 1.1);
    sh.addColorStop(0, 'rgba(90,24,32,.22)'); sh.addColorStop(1, 'rgba(90,24,32,0)');
    g.fillStyle = sh; g.beginPath(); g.ellipse(cx, cy + R * 1.02, R * 1.1, R * 0.22, 0, 0, 7); g.fill();
  }
  g.translate(cx, cy); g.rotate(tilt);
  // anneau : trait épais argent + reflet
  const t = R * 0.2;
  const ring = g.createLinearGradient(-R, -R, R, R);
  ring.addColorStop(0, '#f4f5f7'); ring.addColorStop(0.45, '#b9bec6'); ring.addColorStop(0.7, '#e9ebee'); ring.addColorStop(1, '#9aa0a8');
  g.strokeStyle = ring; g.lineWidth = t;
  g.beginPath(); g.ellipse(0, 0, R, R * squash, 0, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = t * 0.22;
  g.beginPath(); g.ellipse(0, 0, R + t * 0.18, R * squash + t * 0.18, 0, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
  // chaton + grenat (sur le dessus de l'anneau ; au centre vu de dessus)
  const sy = k === 2 ? 0 : -R * squash - t * 0.2, sr = R * (k === 3 ? 0.3 : 0.26);
  g.fillStyle = '#c9ced6'; g.beginPath(); g.arc(0, sy, sr * 1.18, 0, 7); g.fill();
  const st = g.createRadialGradient(-sr * 0.35, sy - sr * 0.35, sr * 0.1, 0, sy, sr);
  st.addColorStop(0, '#d0606c'); st.addColorStop(0.5, GARNET); st.addColorStop(1, DEEP);
  g.fillStyle = st; g.beginPath(); g.arc(0, sy, sr, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(-sr * 0.35, sy - sr * 0.38, sr * 0.2, 0, 7); g.fill();
  g.restore();
}

/** Petit appareil photo au trait (boutons de l'écran Photos). */
function camera(g: G, x: number, y: number, s: number, color: string) {
  g.save(); g.translate(x, y); g.scale(s / 24, s / 24);
  g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = 'round';
  rr(g, 2, 7, 20, 14, 3); g.stroke();
  g.beginPath(); g.moveTo(8, 7); g.lineTo(9.5, 4); g.lineTo(14.5, 4); g.lineTo(16, 7); g.stroke();
  g.beginPath(); g.arc(12, 14, 4, 0, 7); g.stroke();
  g.restore();
}

/**
 * Station 11 : fiche d'un modèle, ses photos prises au téléphone (la grille de l'app : la première est la principale).
 * `n` = photos déjà prises (la scène 3D redessine l'écran à chaque déclenchement).
 */
export function drawPhotosScreen(g: G, F: Fonts, n = 4) {
  const S = (w: number, px: number) => `${w} ${px}px ${F.sans}`;
  const M = (px: number, w = 500) => `${w} ${px}px ${F.mono}`;
  const P = DEMO.photos;
  phoneHeader(g, F, 'Modèles', P.collection);
  text(g, P.model, 24, 146, S(600, 22));
  const mw = metal(g, 24, 176, P.metal, 12, F);
  text(g, `${P.price} · ${P.left} pièce disponible`, 24 + mw + 10, 176, S(400, 13), SUB);
  text(g, 'PHOTOS', 24, 222, M(10.5), MUTED);
  text(g, `${n} / ${P.max}`, 416, 222, M(11.5), n ? DEEP : MUTED, 'right');
  // grille : 3 colonnes, la principale occupe 2 × 2
  const X = 24, Y = 236, GAP = 8, C3 = (392 - 2 * GAP) / 3;
  const cell = (i: number): [number, number, number, number] => {
    if (i === 0) return [X, Y, 2 * C3 + GAP, 2 * C3 + GAP];
    if (i === 1) return [X + 2 * (C3 + GAP), Y, C3, C3];
    if (i === 2) return [X + 2 * (C3 + GAP), Y + C3 + GAP, C3, C3];
    const j = i - 3;
    return [X + (j % 3) * (C3 + GAP), Y + 2 * (C3 + GAP) + Math.floor(j / 3) * (C3 + GAP), C3, C3];
  };
  if (n === 0) {
    const [x, y, w] = cell(0);
    const H = w;
    rr(g, x, y, 392, H, 14); g.fillStyle = SOFT; g.fill();
    g.setLineDash([7, 6]); g.strokeStyle = '#d9b9b5'; g.lineWidth = 1.5; rr(g, x + 0.75, y + 0.75, 390.5, H - 1.5, 14); g.stroke(); g.setLineDash([]);
    g.fillStyle = GARNET; g.beginPath(); g.arc(220, y + H / 2 - 26, 32, 0, 7); g.fill();
    camera(g, 220 - 16, y + H / 2 - 42, 32, '#fff');
    text(g, 'Photographier le bijou', 220, y + H / 2 + 34, S(600, 17), INK, 'center');
    text(g, `jusqu’à ${P.max} photos, sous tous les angles`, 220, y + H / 2 + 58, S(400, 12.5), MUTED, 'center');
  } else {
    for (let i = 0; i < 6; i++) {
      const [x, y, w, h] = cell(i);
      if (i < n) {
        g.save(); rr(g, x, y, w, h, i ? 10 : 14); g.clip();
        drawJewelPhoto(g, x, y, w, h, i);
        g.restore();
        if (i === 0) {
          const bw = width(g, 'Principale', S(600, 11.5)) + 34;
          rr(g, x + 10, y + h - 34, bw, 24, 12); g.fillStyle = 'rgba(42,20,24,.72)'; g.fill();
          g.fillStyle = GOLD; g.beginPath();
          for (let a = 0; a < 10; a++) { const r = a % 2 ? 3 : 7, an = -Math.PI / 2 + (a * Math.PI) / 5; g.lineTo(x + 24 + r * Math.cos(an), y + h - 22 + r * Math.sin(an)); }
          g.closePath(); g.fill();
          text(g, 'Principale', x + 36, y + h - 17.5, S(600, 11.5), '#fff');
        } else {
          g.fillStyle = 'rgba(42,20,24,.62)'; g.beginPath(); g.arc(x + 17, y + 17, 11, 0, 7); g.fill();
          text(g, String(i + 1), x + 17, y + 21.5, S(600, 12), '#fff', 'center');
        }
      } else {
        rr(g, x, y, w, h, 10); g.fillStyle = SOFT; g.fill();
        g.setLineDash([5, 5]); g.strokeStyle = '#e3cdca'; g.lineWidth = 1.2; rr(g, x + 0.6, y + 0.6, w - 1.2, h - 1.2, 10); g.stroke(); g.setLineDash([]);
        if (i === n) { g.strokeStyle = GARNET; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w / 2 - 9, y + h / 2); g.lineTo(x + w / 2 + 9, y + h / 2); g.moveTo(x + w / 2, y + h / 2 - 9); g.lineTo(x + w / 2, y + h / 2 + 9); g.stroke(); }
      }
    }
  }
  // boutons : appareil (plein) + photothèque
  const by = 236 + 3 * (C3 + GAP) + 6;
  rr(g, 24, by, 236, 52, 12); g.fillStyle = GARNET; g.fill();
  camera(g, 52, by + 14, 24, '#fff');
  text(g, n ? 'Encore une' : 'Appareil photo', 88, by + 32, S(600, 15), '#fff');
  rr(g, 270, by, 146, 52, 12); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = BORDER; g.lineWidth = 1; g.stroke();
  text(g, 'Photothèque', 343, by + 32, S(500, 14), INK, 'center');
  text(g, n ? 'Touchez une photo pour la ranger ou la mettre en principale.' : 'Optimisées sur le téléphone, rangées par modèle.', 24, by + 80, S(400, 12), MUTED);
  // boutique en ligne : les photos partent avec le fichier produits
  const ey = by + 102;
  box(g, 24, ey, 392, 70, n ? OK_LINE : BORDER, n ? '#f6fcf8' : '#fff');
  text(g, `BOUTIQUE EN LIGNE · ${DEMO.eshop.platform.toUpperCase()}`, 42, ey + 26, M(10), n ? OK : MUTED);
  text(g, n ? `${n} photo${n > 1 ? 's' : ''} prête${n > 1 ? 's' : ''} pour le fichier produits` : 'Aucune photo pour l’instant', 42, ey + 50, S(500, 13.5), INK);
  if (n) { g.fillStyle = OK; g.beginPath(); g.arc(388, ey + 35, 13, 0, 7); g.fill(); tick(g, 382, ey + 35, '#fff', 2, 0.9); }
}

/** Petit QR stylisé (déterministe), pour les étiquettes et le viseur. */
export function drawQr(g: G, x: number, y: number, size: number, seed: number, bg = '#ffffff', fg = INK) {
  const n = 13, s = size / n;
  g.fillStyle = bg; g.fillRect(x, y, size, size);
  g.fillStyle = fg;
  let r = seed * 9301 + 49297;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const finder = (i < 4 && j < 4) || (i > n - 5 && j < 4) || (i < 4 && j > n - 5);
    if (finder) continue;
    if (rand() > 0.52) g.fillRect(x + i * s, y + j * s, s + 0.2, s + 0.2);
  }
  const fp = (fx: number, fy: number) => {
    g.fillRect(x + fx * s, y + fy * s, s * 3, s * 3);
    g.fillStyle = bg; g.fillRect(x + (fx + 0.6) * s, y + (fy + 0.6) * s, s * 1.8, s * 1.8);
    g.fillStyle = fg; g.fillRect(x + (fx + 1.05) * s, y + (fy + 1.05) * s, s * 0.9, s * 0.9);
  };
  fp(0, 0); fp(n - 3, 0); fp(0, n - 3);
}

export const LAPTOP_SCREENS = { journee: drawJourneeScreen, batch: drawBatchScreen, price: drawPriceScreen, deposit: drawDepositScreen, registry: drawRegistryScreen, eshop: drawEshopScreen } as const;
export const PHONE_SCREENS = { purchase: drawPurchaseScreen, melt: drawMeltScreen, inventory: drawInventoryScreen, photos: drawPhotosScreen } as const;
export type LaptopScreen = keyof typeof LAPTOP_SCREENS;
export type PhoneScreen = keyof typeof PHONE_SCREENS;
