/**
 * Écrans de la scène « Site connecté » (docs/16_SITE_CONNECTE.md §5) : le site d'un atelier, l'app OrfèSync,
 * le téléphone d'une cliente et la carte produit qui vole de l'app au site.
 * Atelier FICTIF (`src/demo-atelier.ts`) : jamais un atelier réel.
 * `stage` : 0 = bague pas encore publiée · 1 = publiée sur le site · 2 = vendue en ligne, revenue dans l'app.
 */
import { DEMO } from '@/demo-atelier';
import { drawJewelPhoto, logo, rr, type Fonts } from './screens';

type G = CanvasRenderingContext2D;
export type Stage = 0 | 1 | 2;

const INK = '#2a1418';
const SUB = '#5b4a47';
const MUTED = '#8a7773';
const LINE = '#eee5e1';
const BORDER = '#e2d7d2';
const GARNET = '#8a2a35';
const DEEP = '#5a1820';
const SOFT = '#faf3f1';
const CREAM = '#f7f1ea';
const OK = '#2f7a49';
const OK_SOFT = '#ecf7ef';
const GOLD = '#d9a441';

const SITE_HOST = 'atelierdeslices.fr';
const RING = { name: DEMO.photos.model, detail: 'Argent 925, grenat', price: DEMO.photos.price, order: 'n° 1042', buyer: 'Inès B.' };
const PRODUCTS = [
  { name: 'Créoles « Lices »', price: '74,00 €', stock: '2 en stock', angle: 1 },
  { name: 'Jonc martelé', price: '89,00 €', stock: 'Dernière pièce', angle: 3 },
  { name: 'Pendentif grain', price: '68,00 €', stock: '3 en stock', angle: 2 },
];

const text = (g: G, s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = 'left') => {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); g.textAlign = 'left';
};
function tick(g: G, x: number, y: number, color: string, w = 2.2, s = 1) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * s, y + 5 * s); g.lineTo(x + 14 * s, y - 5 * s); g.stroke();
}
function pill(g: G, x: number, y: number, label: string, color: string, bg: string, px: number, F: Fonts, align: 'left' | 'right' = 'left') {
  g.font = `600 ${px}px ${F.sans}`;
  const w = g.measureText(label).width + px * 1.3, h = px * 1.9;
  const x0 = align === 'right' ? x - w : x;
  g.fillStyle = bg; rr(g, x0, y, w, h, h / 2); g.fill();
  text(g, label, x0 + px * 0.65, y + h * 0.68, `600 ${px}px ${F.sans}`, color);
  return w;
}
/** Petits ronds de fenêtre (barre de titre). */
function dots(g: G, x: number, y: number, r: number) {
  ['#e7b7b0', '#ecd3a5', '#c9dcc2'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + i * r * 3.2, y, r, 0, 7); g.fill(); });
}
function lock(g: G, x: number, y: number, s: number, color: string) {
  g.strokeStyle = color; g.lineWidth = s * 0.16; g.lineCap = 'round';
  g.beginPath(); g.arc(x + s / 2, y + s * 0.42, s * 0.28, Math.PI, 0); g.stroke();
  g.fillStyle = color; rr(g, x + s * 0.1, y + s * 0.42, s * 0.8, s * 0.55, s * 0.1); g.fill();
}

/**
 * Fiche produit (grille du site et carte volante : même dessin, pour que la carte se fonde dans la case).
 * Coordonnées logiques 335 × 380.
 */
export const CARD = { w: 335, h: 380 };
export function drawProductCard(g: G, F: Fonts, x: number, y: number, p: { name: string; price: string; stock: string; angle: number }, sold = false, fresh = false) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#fff'; rr(g, 0, 0, CARD.w, CARD.h, 14); g.fill();
  g.strokeStyle = fresh ? GARNET : LINE; g.lineWidth = fresh ? 2.5 : 1.5; rr(g, 0.75, 0.75, CARD.w - 1.5, CARD.h - 1.5, 14); g.stroke();
  g.save(); rr(g, 10, 10, CARD.w - 20, 236, 9); g.clip();
  drawJewelPhoto(g, 10, 10, CARD.w - 20, 236, p.angle);
  if (sold) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(10, 10, CARD.w - 20, 236); }
  g.restore();
  if (fresh && !sold) pill(g, 22, 22, 'Nouveau', '#fff', GARNET, 15, F);
  text(g, p.name, 20, 284, `600 22px ${F.sans}`, sold ? MUTED : INK);
  text(g, p.price, 20, 318, `500 19px ${F.mono}`, sold ? MUTED : SUB);
  if (sold) {
    g.strokeStyle = MUTED; g.lineWidth = 2; g.beginPath(); g.moveTo(20, 312); g.lineTo(20 + g.measureText(p.price).width, 312); g.stroke();
    pill(g, 20, 336, 'Vendue', '#fff', DEEP, 15, F);
  } else {
    pill(g, 20, 336, p.stock, p.stock.startsWith('Dernière') || p.stock === 'Pièce unique' ? '#7a4a0a' : OK, p.stock.startsWith('Dernière') || p.stock === 'Pièce unique' ? '#fbf0dc' : OK_SOFT, 15, F);
  }
  g.restore();
}
export const RING_CARD = { name: RING.name, price: RING.price, stock: 'Pièce unique', angle: 0 };

/** Site de l'atelier, 1600 × 1000. La 4e case de la grille reçoit la bague. */
export const SITE = { w: 1600, h: 1000 };
export const SLOT = { x: 80 + 3 * (CARD.w + 27), y: 580, w: CARD.w, h: CARD.h };

export function drawSiteScreen(g: G, F: Fonts, stage: Stage) {
  const { w: W, h: H } = SITE;
  g.fillStyle = '#fffdfb'; g.fillRect(0, 0, W, H);
  // barre du navigateur
  g.fillStyle = '#f1ebe4'; g.fillRect(0, 0, W, 64);
  g.fillStyle = BORDER; g.fillRect(0, 63, W, 1);
  dots(g, 32, 32, 8);
  g.fillStyle = '#fff'; rr(g, 520, 14, 560, 36, 18); g.fill();
  lock(g, 544, 22, 18, MUTED);
  text(g, SITE_HOST, 572, 39, `500 18px ${F.sans}`, SUB);
  // en-tête du site
  text(g, 'Atelier des Lices', 80, 118, `600 30px ${F.sans}`, INK);
  g.fillStyle = GARNET; g.beginPath(); g.moveTo(330, 96); g.lineTo(337, 103); g.lineTo(330, 110); g.lineTo(323, 103); g.closePath(); g.fill();
  const nav = ['Collections', 'Sur-mesure', 'L’atelier'];
  let nx = 900;
  nav.forEach((n) => { text(g, n, nx, 116, `500 19px ${F.sans}`, SUB); nx += g.measureText(n).width + 44; });
  const cart = stage === 2 ? 'Panier (0)' : 'Panier';
  g.strokeStyle = INK; g.lineWidth = 1.5; rr(g, 1380, 90, 140, 40, 20); g.stroke();
  text(g, cart, 1450, 116, `500 17px ${F.sans}`, INK, 'center');
  g.fillStyle = LINE; g.fillRect(80, 150, W - 160, 1);
  // héros
  text(g, 'Collection Hiver 2026', 80, 222, `500 18px ${F.mono}`, GARNET);
  text(g, 'Bijoux en argent,', 80, 300, `500 66px ${F.sans}`, INK);
  text(g, 'faits main à Rennes.', 80, 372, `500 66px ${F.sans}`, GARNET);
  text(g, 'Pièces uniques et petites séries, dessinées et fabriquées à l’atelier.', 80, 420, `400 20px ${F.sans}`, SUB);
  g.fillStyle = INK; rr(g, 80, 446, 270, 50, 25); g.fill();
  text(g, 'Découvrir la collection', 215, 478, `500 17px ${F.sans}`, '#fff', 'center');
  g.save(); rr(g, 880, 176, 640, 330, 18); g.clip(); drawJewelPhoto(g, 880, 176, 640, 330, 1); g.restore();
  // nouveautés
  text(g, 'Nouveautés', 80, 552, `600 28px ${F.sans}`, INK);
  text(g, 'Voir tout →', W - 80, 552, `500 18px ${F.sans}`, GARNET, 'right');
  PRODUCTS.forEach((p, i) => drawProductCard(g, F, 80 + i * (CARD.w + 27), SLOT.y, p));
  if (stage === 0) {
    g.setLineDash([10, 8]); g.strokeStyle = BORDER; g.lineWidth = 2; rr(g, SLOT.x + 1, SLOT.y + 1, SLOT.w - 2, SLOT.h - 2, 14); g.stroke(); g.setLineDash([]);
    text(g, 'Bientôt en ligne', SLOT.x + SLOT.w / 2, SLOT.y + SLOT.h / 2 + 6, `500 19px ${F.sans}`, MUTED, 'center');
  } else {
    drawProductCard(g, F, SLOT.x, SLOT.y, RING_CARD, stage === 2, true);
  }
}

/** Fenêtre de l'app OrfèSync, écran Modèles, 1200 × 800. */
export const APP = { w: 1200, h: 800 };
/** Ligne de la bague dans l'écran Modèles (départ de la carte volante). */
export const APP_ROW = { x: 250, y: 420, w: 920, h: 70 };

export function drawAppScreen(g: G, F: Fonts, stage: Stage) {
  const { w: W, h: H } = APP;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f5efea'; g.fillRect(0, 0, W, 48);
  g.fillStyle = BORDER; g.fillRect(0, 47, W, 1);
  dots(g, 26, 24, 7);
  text(g, 'OrfèSync', W / 2, 31, `500 17px ${F.sans}`, SUB, 'center');
  // barre latérale
  g.fillStyle = SOFT; g.fillRect(0, 48, 220, H - 48);
  g.fillStyle = BORDER; g.fillRect(219, 48, 1, H - 48);
  logo(g, 24, 70, 30);
  text(g, 'Atelier des Lices', 62, 92, `600 16px ${F.sans}`, INK);
  const items = ['Ma journée', 'Matière', 'Modèles', 'Ventes', 'Livre de police', 'Mon site'];
  items.forEach((it, i) => {
    const y = 140 + i * 46;
    if (it === 'Modèles') { g.fillStyle = '#fff'; rr(g, 12, y - 26, 196, 40, 8); g.fill(); g.strokeStyle = BORDER; g.lineWidth = 1; rr(g, 12.5, y - 25.5, 195, 39, 8); g.stroke(); }
    g.fillStyle = it === 'Modèles' ? GARNET : '#c9b8b3'; g.beginPath(); g.arc(32, y - 6, 5, 0, 7); g.fill();
    text(g, it, 50, y, `${it === 'Modèles' ? 600 : 500} 17px ${F.sans}`, it === 'Modèles' ? GARNET : SUB);
  });
  // contenu
  text(g, 'Modèles', 250, 108, `600 32px ${F.sans}`, INK);
  text(g, 'Collection Hiver 2026 · 4 modèles', 250, 140, `400 17px ${F.sans}`, MUTED);
  const head = ['Modèle', 'Prix', 'Pièces', 'Site'];
  const cx = [250, 700, 830, 950];
  head.forEach((h, i) => text(g, h.toUpperCase(), cx[i]!, 196, `500 13px ${F.mono}`, MUTED));
  g.fillStyle = LINE; g.fillRect(250, 210, 920, 1);
  const rows = [
    { name: 'Créoles « Lices »', price: '74,00 €', left: '2' },
    { name: 'Jonc martelé', price: '89,00 €', left: '1' },
    { name: 'Pendentif grain d’argent', price: '68,00 €', left: '3' },
  ];
  rows.forEach((r, i) => {
    const y = 214 + i * 70;
    g.save(); rr(g, 250, y + 12, 46, 46, 6); g.clip(); drawJewelPhoto(g, 250, y + 12, 46, 46, PRODUCTS[i]!.angle); g.restore();
    text(g, r.name, 312, y + 42, `500 18px ${F.sans}`, INK);
    text(g, r.price, cx[1]!, y + 42, `500 17px ${F.mono}`, SUB);
    text(g, r.left, cx[2]! + 16, y + 42, `500 17px ${F.mono}`, SUB);
    pill(g, cx[3]!, y + 24, 'En ligne', OK, OK_SOFT, 14, F);
    g.fillStyle = LINE; g.fillRect(250, y + 70, 920, 1);
  });
  // la bague
  const y = APP_ROW.y;
  g.fillStyle = stage === 2 ? OK_SOFT : '#fbf3f1'; rr(g, 240, y + 4, 940, 62, 8); g.fill();
  g.save(); rr(g, 250, y + 12, 46, 46, 6); g.clip(); drawJewelPhoto(g, 250, y + 12, 46, 46, 0); g.restore();
  text(g, RING.name, 312, y + 34, `600 18px ${F.sans}`, INK);
  text(g, '4 photos · Ag 925 · grenat', 312, y + 56, `400 14px ${F.sans}`, MUTED);
  text(g, RING.price, cx[1]!, y + 42, `500 17px ${F.mono}`, SUB);
  text(g, stage === 2 ? '0' : '1', cx[2]! + 16, y + 42, `600 17px ${F.mono}`, stage === 2 ? OK : SUB);
  if (stage === 0) { g.fillStyle = GARNET; rr(g, cx[3]!, y + 18, 120, 36, 6); g.fill(); text(g, 'Publier', cx[3]! + 60, y + 42, `600 16px ${F.sans}`, '#fff', 'center'); }
  else if (stage === 1) pill(g, cx[3]!, y + 24, 'En ligne', OK, OK_SOFT, 14, F);
  else pill(g, cx[3]!, y + 24, 'Vendue', '#fff', DEEP, 14, F);
  // panneau du bas : ce qui vient de se passer
  const py = 540;
  if (stage < 2) {
    g.fillStyle = SOFT; rr(g, 250, py, 920, 200, 12); g.fill();
    g.strokeStyle = BORDER; g.lineWidth = 1; rr(g, 250.5, py + 0.5, 919, 199, 12); g.stroke();
    text(g, stage === 0 ? 'PRÊTE À PUBLIER' : 'PUBLIÉE SUR VOTRE SITE', 280, py + 44, `500 14px ${F.mono}`, GARNET);
    text(g, stage === 0 ? 'Bague « Lices » : photos, prix et pièce disponible' : `${SITE_HOST} · à l’instant`, 280, py + 84, `500 22px ${F.sans}`, INK);
    const lines = stage === 0 ? ['4 photos allégées sur l’appareil', 'Prix au cours du jour : 96,00 €', '1 pièce en stock'] : ['Fiche créée dans « Nouveautés »', 'Photos, prix et stock envoyés', 'Mise à jour automatique à chaque vente'];
    lines.forEach((l, i) => { tick(g, 282, py + 122 + i * 30, stage === 0 ? MUTED : OK, 2.4, 0.9); text(g, l, 308, py + 128 + i * 30, `400 17px ${F.sans}`, SUB); });
  } else {
    g.fillStyle = OK_SOFT; rr(g, 250, py, 920, 200, 12); g.fill();
    g.strokeStyle = '#c4e3cd'; g.lineWidth = 1; rr(g, 250.5, py + 0.5, 919, 199, 12); g.stroke();
    text(g, 'VENTE EN LIGNE', 280, py + 44, `500 14px ${F.mono}`, OK);
    text(g, `Commande ${RING.order} · ${RING.buyer} · ${RING.price}`, 280, py + 84, `600 22px ${F.sans}`, INK);
    ['Stock', 'Recettes', 'Livre de police', 'Fiche cliente'].forEach((l, i) => {
      const x = 280 + i * 215;
      g.fillStyle = '#fff'; rr(g, x, py + 116, 200, 52, 8); g.fill();
      g.fillStyle = OK; g.beginPath(); g.arc(x + 26, py + 142, 13, 0, 7); g.fill(); tick(g, x + 20, py + 142, '#fff', 2.2, 0.85);
      text(g, l, x + 50, py + 148, `500 17px ${F.sans}`, INK);
    });
  }
}

/** Téléphone de la cliente, 440 × 880 : accueil du site, fiche de la bague, puis commande confirmée. */
export const PHONE = { w: 440, h: 880 };
export function drawPhoneScreen(g: G, F: Fonts, stage: Stage) {
  const { w: W, h: H } = PHONE;
  g.fillStyle = '#fffdfb'; g.fillRect(0, 0, W, H);
  text(g, '9:41', 34, 44, `600 19px ${F.sans}`, INK);
  g.fillStyle = INK; rr(g, W - 66, 30, 34, 16, 4); g.fill();
  g.fillStyle = '#f1ebe4'; rr(g, 20, 64, W - 40, 40, 20); g.fill();
  lock(g, 128, 75, 15, MUTED);
  text(g, SITE_HOST, 150, 90, `500 16px ${F.sans}`, SUB);
  text(g, 'Atelier des Lices', 24, 148, `600 22px ${F.sans}`, INK);
  g.strokeStyle = INK; g.lineWidth = 2; [0, 8, 16].forEach((d) => { g.beginPath(); g.moveTo(W - 56, 134 + d); g.lineTo(W - 28, 134 + d); g.stroke(); });
  if (stage === 0) {
    g.save(); rr(g, 20, 176, W - 40, 340, 16); g.clip(); drawJewelPhoto(g, 20, 176, W - 40, 340, 3); g.restore();
    text(g, 'COLLECTION HIVER 2026', 24, 562, `500 14px ${F.mono}`, GARNET);
    text(g, 'Bijoux en argent,', 24, 606, `500 34px ${F.sans}`, INK);
    text(g, 'faits main à Rennes.', 24, 646, `500 34px ${F.sans}`, GARNET);
    g.fillStyle = INK; rr(g, 24, 684, 230, 50, 25); g.fill();
    text(g, 'Découvrir', 139, 715, `500 17px ${F.sans}`, '#fff', 'center');
    return;
  }
  g.save(); rr(g, 20, 176, W - 40, 360, 16); g.clip(); drawJewelPhoto(g, 20, 176, W - 40, 360, 0); g.restore();
  [0, 1, 2, 3].forEach((i) => { g.fillStyle = i === 0 ? INK : BORDER; g.beginPath(); g.arc(W / 2 - 27 + i * 18, 556, 4.5, 0, 7); g.fill(); });
  text(g, RING.name, 24, 606, `600 28px ${F.sans}`, INK);
  text(g, RING.detail, 24, 638, `400 17px ${F.sans}`, MUTED);
  text(g, RING.price, 24, 680, `600 24px ${F.mono}`, INK);
  if (stage === 1) {
    pill(g, W - 24, 658, 'Pièce unique', '#7a4a0a', '#fbf0dc', 14, F, 'right');
    g.fillStyle = GARNET; rr(g, 24, 716, W - 48, 60, 30); g.fill();
    text(g, 'Ajouter au panier', W / 2, 753, `600 19px ${F.sans}`, '#fff', 'center');
    text(g, 'Livraison suivie · retour 14 jours', W / 2, 812, `400 15px ${F.sans}`, MUTED, 'center');
  } else {
    g.fillStyle = OK_SOFT; rr(g, 24, 704, W - 48, 128, 16); g.fill();
    g.fillStyle = OK; g.beginPath(); g.arc(60, 748, 18, 0, 7); g.fill(); tick(g, 51, 748, '#fff', 3, 1.1);
    text(g, 'Commande confirmée', 92, 755, `600 20px ${F.sans}`, INK);
    text(g, `${RING.order} · merci ${RING.buyer.split(' ')[0]} !`, 44, 802, `400 16px ${F.sans}`, SUB);
  }
}

/** Carte produit volante, 335 × 380 (même dessin que la case du site). */
export function drawFlyingCard(g: G, F: Fonts) {
  g.clearRect(0, 0, CARD.w, CARD.h);
  drawProductCard(g, F, 0, 0, RING_CARD, false, true);
}

export const SPARK = GOLD;
