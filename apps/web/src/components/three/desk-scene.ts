import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js';
import { DEMO } from '@/demo-atelier';
import { LAPTOP_SCREENS, PHONE_SCREENS, drawPhotosScreen, drawQr, logo, rr, type LaptopScreen, type PhoneScreen } from './screens';

/**
 * Atelier de bijoutier en 3D (docs/8_SITE_SCENE_3D.md), rendu « bicolore » :
 * matériaux toon blancs, lumière ambiante grenat (les ombres deviennent grenat), soleil blanc rasant,
 * contours fins encre. L'or ne sert qu'au métal en fusion et aux étincelles.
 * La caméra suit des « stations » pilotées par le scroll (accueil) ou posées (pages fonctionnalités).
 */

export const C = {
  grenat: '#8a2a35',
  grenatDeep: '#5a1820',
  ink: '#2a1418',
  paper: '#ffffff',
  bench: '#f6f1ea',
  cream: '#efe6da',
  /** Réservé au métal en fusion et aux étincelles. */
  gold: '#d9a441',
};
const HOT = '#ff7a2e';
const COOL = '#c9ced6';

type V3 = [number, number, number];
export interface Station { pos: V3; target: V3 }

/**
 * Stations caméra (docs/8 §5) : 0 vue d'ensemble, 1 bocal et balance, 2 creuset et chalumeau, 3 laminoir et fil,
 * 4 cheville, triboulet et scie, 5 plateau et téléphone, 6 boîte de dépôt, 7 livre de police, 8 vue de dessus.
 * 9 = gros plan sur le portable, 10 = idem, écran Boutique en ligne (pages fonctionnalités uniquement).
 * 11 = coin photo : le téléphone photographie la bague (après la fabrication, sur le parcours de l'accueil).
 */
export const STATIONS: Station[] = [
  { pos: [12.2, 11.8, 16.6], target: [0.3, 0.2, 0.4] },
  { pos: [-1.4, 3.6, 6.0], target: [-4.6, 0.55, 1.4] },
  { pos: [-0.8, 3.95, 4.1], target: [-4.65, 0.35, -0.95] },
  { pos: [10.8, 5.6, 4.4], target: [5.6, 0.6, -0.6] },
  { pos: [2.2, 4.6, 9.8], target: [2.5, 0.2, 4.1] },
  { pos: [-0.2, 4.9, 8.0], target: [-1.6, 0.5, 3.3] },
  { pos: [8.0, 3.7, 6.9], target: [4.9, 0.45, 2.6] },
  { pos: [3.4, 3.4, 5.4], target: [2.0, 0.5, -0.2] },
  { pos: [0.01, 23, 7.0], target: [0, 0, 0.6] },
  { pos: [0.95, 3.3, 2.6], target: [0.1, 1.2, -3.7] },
  { pos: [1.75, 3.25, 2.45], target: [0.1, 1.2, -3.7] },
  { pos: [0.45, 3.75, 5.6], target: [-2.35, 0.5, 0.8] },
];

/** Moments animés (docs/8 §5) : un par station 0 → 7, plus le coin photo (11). */
export type Moment = 'lamp' | 'weigh' | 'melt' | 'roll' | 'ring' | 'photo' | 'scan' | 'box' | 'registry';
// station 0 : lampe laissée éteinte (choix de Léo, déc. 2026) ; le moment « lamp » reste disponible mais n'est plus joué.
export const STATION_MOMENT: (Moment | null)[] = [null, 'weigh', 'melt', 'roll', 'ring', 'scan', 'box', 'registry', null, null, null, 'photo'];
/** Parcours de l'accueil : ordre des stations au scroll (le coin photo vient juste après la fabrication). */
const PATH = [0, 1, 2, 3, 4, 11, 5, 6, 7, 8];
/** Rang de chaque station sur le parcours (-1 = hors parcours). */
const RANK = STATIONS.map((_, i) => PATH.indexOf(i));

/** Écran affiché sur le portable et le téléphone selon la station. */
const LAPTOP_AT: LaptopScreen[] = ['journee', 'journee', 'journee', 'batch', 'price', 'deposit', 'deposit', 'registry', 'journee', 'journee', 'eshop', 'eshop'];
const PHONE_AT: PhoneScreen[] = ['purchase', 'purchase', 'melt', 'melt', 'inventory', 'inventory', 'inventory', 'purchase', 'purchase', 'purchase', 'inventory', 'photos'];

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, scale = 1) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function fonts() {
  const css = getComputedStyle(document.documentElement);
  const pick = (v: string, fb: string) => (css.getPropertyValue(v).trim() || fb);
  return { sans: pick('--font-geist-sans', 'system-ui'), mono: pick('--font-geist-mono', 'monospace'), hand: pick('--font-caveat', 'cursive') };
}

function isSoftwareGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch { return false; }
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
/** Portion [a, b] d'un temps t, lissée. */
const seg = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function createDeskScene(canvas: HTMLCanvasElement) {
  const F = fonts();
  // tablettes / mobiles (iPad…) : mémoire GPU limitée, Safari perd le contexte WebGL si on charge trop
  const touch = window.matchMedia('(pointer: coarse)').matches;
  // GPU logiciel (SwiftShader, llvmpipe… : machines sans accélération, robots type Lighthouse) :
  // chaque image coûte des centaines de ms de CPU → pas d'antialias, densité 1, caméra immobile au repos.
  const soft = isSoftwareGL();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !soft, alpha: false, powerPreference: touch ? 'default' : 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // recalculée seulement quand un objet bouge (voir frame)
  renderer.setClearColor(C.bench);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bench);
  scene.fog = new THREE.Fog(C.bench, 28, 60);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  // —— Lumières : ambiante grenat = ombres grenat ; soleil blanc rasant = ombres longues.
  scene.add(new THREE.AmbientLight(C.grenat, 1.6));
  scene.add(new THREE.HemisphereLight('#ffffff', C.cream, 0.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2.5);
  sun.position.set(-9, 11, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 50 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.022;
  scene.add(sun);

  // —— Matériaux
  const grad = new THREE.DataTexture(new Uint8Array([70, 255]), 2, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const toon = (color: string, extra: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const M = {
    paper: toon(C.paper), bench: toon(C.bench), cream: toon(C.cream), creamDeep: toon('#e0d2bf'),
    grenat: toon(C.grenat), deep: toon(C.grenatDeep), ink: toon(C.ink), steel: toon('#eef0f3'), silver: toon(COOL),
  };
  const lineMat = new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.5 });

  const disposables: { dispose(): void }[] = [renderer, grad, lineMat, ...Object.values(M)];
  const keep = <T extends { dispose(): void }>(d: T) => { disposables.push(d); return d; };

  function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], opts: { outline?: boolean; parent?: THREE.Object3D; shadow?: boolean } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.castShadow = opts.shadow ?? true;
    m.receiveShadow = true;
    if (opts.outline ?? true) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), lineMat));
    (opts.parent ?? scene).add(m);
    disposables.push(geo);
    return m;
  }
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);
  const rrShape = (w: number, h: number, r: number) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  /** Dalle debout : face avant en z = +t/2. */
  const slab = (w: number, h: number, t: number, r: number) => new THREE.ExtrudeGeometry(rrShape(w, h, r), { depth: t, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -t / 2);
  /** Plan à coins arrondis, texture plaquée sur toute la surface (écrans). */
  const roundPlane = (w: number, h: number, r: number) => {
    const geo = new THREE.ShapeGeometry(rrShape(w, h, r), 6);
    const pos = geo.attributes.position!, uv = geo.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / w + 0.5, pos.getY(k) / h + 0.5);
    return geo;
  };
  const group = (pos: V3 = [0, 0, 0], rotY = 0, parent: THREE.Object3D = scene) => { const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = rotY; parent.add(g); return g; };
  const UP = new THREE.Vector3(0, 1, 0);
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  /** Cylindre unitaire (hauteur 1) étiré entre deux points. */
  const unitCyl = (r: number, seg = 12) => new THREE.CylinderGeometry(r, r, 1, seg);
  function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
    tmpA.subVectors(b, a);
    const len = Math.max(1e-4, tmpA.length());
    m.position.copy(a).addScaledVector(tmpA, 0.5);
    m.quaternion.setFromUnitVectors(UP, tmpA.normalize());
    m.scale.set(1, len, 1);
  }
  const rod = (a: V3, b: V3, r: number, mat: THREE.Material, parent?: THREE.Object3D) => {
    const m = mesh(unitCyl(r), mat, [0, 0, 0], [0, 0, 0], { parent, outline: false });
    stretch(m, new THREE.Vector3(...a), new THREE.Vector3(...b));
    return m;
  };
  /** Tore couché (bague posée). */
  const ringGeo = (r: number, t: number) => new THREE.TorusGeometry(r, t, 10, 28);

  // Texture ronde dégradée (flamme, étincelles, poussière, lueurs) : teintée par la couleur du matériau
  const glow = keep(canvasTex(64, 64, (x) => {
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  }));
  const tickTex = keep(canvasTex(64, 64, (x) => {
    x.fillStyle = '#2f7a49'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(18, 33); x.lineTo(28, 43); x.lineTo(47, 22); x.stroke();
  }));

  // —— Établi (plateau fini : on voit son chant avant, la cheville et la peau) + mur
  const BENCH_FRONT = 4.8;
  mesh(box(30, 0.6, 10.4), M.bench, [0, -0.3, BENCH_FRONT - 5.2], [0, 0, 0], { outline: false, shadow: false });
  mesh(new THREE.PlaneGeometry(44, 16), M.paper, [0, 7.5, -5.4], [0, 0, 0], { outline: false, shadow: false });
  // liseré du chant : marque le bord de l'établi
  mesh(box(30, 0.04, 0.04), M.creamDeep, [0, 0, BENCH_FRONT], [0, 0, 0], { outline: false, shadow: false });

  // —— Cheville en bois échancrée (V) + peau tendue dessous (station 4)
  const PIN_X = 1.6;
  {
    const s = new THREE.Shape();
    s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0.44, 1.1); s.lineTo(0.15, 1.1); s.lineTo(0, 0.62); s.lineTo(-0.15, 1.1); s.lineTo(-0.44, 1.1); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }).rotateX(Math.PI / 2);
    mesh(geo, M.cream, [PIN_X, 0.12, BENCH_FRONT], [0, 0, 0]);
  }
  /** Hauteur de la peau en (x, z) — partagée par la géométrie et la chute des copeaux. */
  const SKIN = { x0: PIN_X - 1.4, x1: PIN_X + 1.4, z0: BENCH_FRONT, z1: BENCH_FRONT + 1.8 };
  const skinY = (u: number, v: number) => mix(-0.42, -0.55, v) - 0.85 * Math.sin(Math.PI * v) * (0.72 + 0.28 * Math.sin(Math.PI * u));
  {
    const geo = new ParametricGeometry((u: number, v: number, t: THREE.Vector3) => t.set(mix(SKIN.x0, SKIN.x1, u), skinY(u, v), mix(SKIN.z0, SKIN.z1, v)), 18, 12);
    const skin = toon('#e6d3bd', { side: THREE.DoubleSide });
    keep(skin);
    mesh(geo, skin, [0, 0, 0], [0, 0, 0], { outline: false });
    rod([SKIN.x0 - 0.1, -0.55, SKIN.z1], [SKIN.x1 + 0.1, -0.55, SKIN.z1], 0.035, M.ink);
    rod([SKIN.x0 - 0.1, -0.55, SKIN.z1], [SKIN.x0 - 0.1, -0.45, SKIN.z0 + 0.02], 0.02, M.ink);
    rod([SKIN.x1 + 0.1, -0.55, SKIN.z1], [SKIN.x1 + 0.1, -0.45, SKIN.z0 + 0.02], 0.02, M.ink);
  }
  const skinAt = (x: number, z: number) => skinY(clamp01((x - SKIN.x0) / (SKIN.x1 - SKIN.x0)), clamp01((z - SKIN.z0) / (SKIN.z1 - SKIN.z0)));

  // —— Portable : l'app à l'écran (l'écran change avec la station)
  const SCREEN_SCALE = touch ? 1.25 : 2;
  const laptop = { screen: null as THREE.MeshBasicMaterial | null, kind: 'journee' as LaptopScreen };
  const laptopTex = new Map<LaptopScreen, THREE.CanvasTexture>();
  const getLaptopTex = (k: LaptopScreen) => {
    let t = laptopTex.get(k);
    if (!t) {
      t = canvasTex(1200, 760, (x) => LAPTOP_SCREENS[k](x, F), SCREEN_SCALE);
      laptopTex.set(k, t);
      // tablettes : deux écrans en mémoire au plus
      if (touch && laptopTex.size > 2) for (const [key, tex] of laptopTex) if (key !== k && key !== laptop.kind) { tex.dispose(); laptopTex.delete(key); break; }
    }
    return t;
  };
  {
    const body = keep(toon(C.cream)), hinge = keep(toon('#dccdb9'));
    const g = group([0, 0, -2.4], 0);
    mesh(slab(3.6, 2.4, 0.12, 0.14).rotateX(-Math.PI / 2), body, [0, 0.06, 0], [0, 0, 0], { parent: g });
    const keys = keep(canvasTex(720, 400, (x) => {
      x.fillStyle = '#dccfbe'; x.fillRect(0, 0, 720, 400);
      x.fillStyle = '#f7f1e9';
      for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) { rr(x, 18 + k * 53, 16 + r * 56, 46, 46, 8); x.fill(); }
      x.fillStyle = '#ebe1d4'; rr(x, 230, 300, 260, 84, 12); x.fill();
    }));
    mesh(new THREE.PlaneGeometry(3.0, 1.25), keep(new THREE.MeshToonMaterial({ map: keys, gradientMap: grad })), [0, 0.1225, -0.35], [-Math.PI / 2, 0, 0], { parent: g, outline: false, shadow: false });
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.9, 16), hinge, [0, 0.12, -1.16], [0, 0, Math.PI / 2], { parent: g, outline: false });
    const lid = new THREE.Group();
    lid.position.set(0, 0.12, -1.18);
    lid.rotation.x = -0.26;
    g.add(lid);
    const SW = 3.4, SH = SW * (760 / 1200), PAD = 0.08, LH = SH + 2 * PAD + 0.04;
    mesh(slab(3.6, LH, 0.07, 0.12), body, [0, LH / 2, 0], [0, 0, 0], { parent: lid });
    const bezel = keep(new THREE.MeshBasicMaterial({ color: '#f8f3ec' }));
    mesh(new THREE.ShapeGeometry(rrShape(SW + 2 * PAD, SH + 2 * PAD, 0.1), 6), bezel, [0, LH / 2, 0.037], [0, 0, 0], { parent: lid, outline: false, shadow: false });
    laptop.screen = keep(new THREE.MeshBasicMaterial({ map: getLaptopTex('journee') }));
    mesh(roundPlane(SW, SH, 0.045), laptop.screen, [0, LH / 2, 0.041], [0, 0, 0], { parent: lid, outline: false, shadow: false });
  }

  // —— Téléphone (achat, fonte, inventaire) : posé, il se lève au-dessus du plateau pendant le scan
  const PHONE_REST = { x: -3.0, z: 1.3, ry: 0.35 };
  const PHONE = { w: 0.82, h: 1.64, pad: 0.045, top: 0.082 };
  const phone = { group: null as unknown as THREE.Group, screen: null as THREE.MeshBasicMaterial | null, kind: 'purchase' as PhoneScreen };
  const phoneTex = new Map<PhoneScreen, THREE.CanvasTexture>();
  /** Écran « photos » : redessiné à chaque déclenchement (nombre de photos déjà prises). */
  let photoN = 0;
  const getPhoneTex = (k: PhoneScreen) => {
    let t = phoneTex.get(k);
    if (!t) { t = canvasTex(440, 880, (x) => (k === 'photos' ? drawPhotosScreen(x, F, photoN) : PHONE_SCREENS[k](x, F)), 2); phoneTex.set(k, t); }
    return t;
  };
  function setPhotoCount(n: number) {
    if (n === photoN) return;
    photoN = n;
    const t = phoneTex.get('photos');
    if (!t) return;
    const g = (t.image as HTMLCanvasElement).getContext('2d')!;
    g.setTransform(2, 0, 0, 2, 0, 0);
    drawPhotosScreen(g, F, n);
    t.needsUpdate = true;
  }
  {
    const g = group([PHONE_REST.x, 0, PHONE_REST.z], PHONE_REST.ry);
    g.rotation.order = 'YXZ'; // cap puis inclinaison (le coin photo le tient debout)
    const body = keep(toon(C.cream)), side = keep(toon('#dccdb9')), bezel = keep(new THREE.MeshBasicMaterial({ color: '#f8f3ec' }));
    const T = 0.08, BW = PHONE.w + 2 * PHONE.pad, BH = PHONE.h + 2 * PHONE.pad;
    mesh(slab(BW + 0.04, BH + 0.04, T, 0.14).rotateX(-Math.PI / 2), body, [0, T / 2, 0], [0, 0, 0], { parent: g });
    mesh(box(0.02, 0.03, 0.22), side, [BW / 2 + 0.025, T / 2, -0.35], [0, 0, 0], { parent: g, outline: false });
    mesh(new THREE.ShapeGeometry(rrShape(BW, BH, 0.12), 6), bezel, [0, T + 0.001, 0], [-Math.PI / 2, 0, 0], { parent: g, outline: false, shadow: false });
    // objectifs au dos (haut de l'écran = −z)
    const lens = keep(toon(C.ink));
    mesh(rbox(0.3, 0.03, 0.3, 0.06), body, [-0.2, -0.012, -0.58], [0, 0, 0], { parent: g, outline: false });
    ([[-0.26, -0.64], [-0.14, -0.52]] as const).forEach(([x, z]) => mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 16), lens, [x, -0.03, z], [0, 0, 0], { parent: g, outline: false, shadow: false }));
    phone.screen = keep(new THREE.MeshBasicMaterial({ map: getPhoneTex('purchase') }));
    mesh(roundPlane(PHONE.w, PHONE.h, 0.08), phone.screen, [0, T + 0.002, 0], [-Math.PI / 2, 0, 0], { parent: g, outline: false, shadow: false });
    phone.group = g;
  }

  // —— Lampe d'établi (station 0 : elle s'allume, poussière dans le faisceau)
  const lamp = { bulb: null as unknown as THREE.MeshBasicMaterial, beam: null as unknown as THREE.MeshBasicMaterial, dust: [] as { s: THREE.Sprite; base: THREE.Vector3; ph: number }[], dustMat: null as unknown as THREE.SpriteMaterial };
  {
    const base = new THREE.Vector3(-2.7, 0, -3.9), elbow = new THREE.Vector3(-2.35, 3.1, -3.3), head = new THREE.Vector3(-1.9, 3.05, -0.9), aim = new THREE.Vector3(-1.5, 0, 1.6);
    mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.14, 40), M.grenat, [base.x, 0.07, base.z]);
    const arm1 = mesh(unitCyl(0.06), M.grenat, [0, 0, 0], [0, 0, 0], { outline: false }); stretch(arm1, tmpB.set(base.x, 0.14, base.z), elbow);
    mesh(new THREE.SphereGeometry(0.13, 16, 12), M.deep, [elbow.x, elbow.y, elbow.z]);
    const neck = head.clone().add(new THREE.Vector3(0, 0.35, 0));
    const arm2 = mesh(unitCyl(0.06), M.grenat, [0, 0, 0], [0, 0, 0], { outline: false }); stretch(arm2, elbow, neck);
    const dir = new THREE.Vector3().subVectors(head, aim).normalize(); // axe de l'abat-jour, vers le haut
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
    const shade = mesh(new THREE.ConeGeometry(0.6, 0.85, 32, 1, true), keep(toon(C.grenat, { side: THREE.DoubleSide })), [head.x, head.y, head.z]);
    shade.quaternion.copy(q);
    lamp.bulb = keep(new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.DoubleSide }));
    const mouth = head.clone().addScaledVector(dir, -0.42);
    const disc = mesh(new THREE.CircleGeometry(0.56, 32), lamp.bulb, [mouth.x, mouth.y, mouth.z], [0, 0, 0], { outline: false, shadow: false });
    disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().negate());
    // faisceau : tronc de cône dégradé, de l'abat-jour à l'établi
    const len = mouth.distanceTo(aim);
    const beamTex = keep(canvasTex(8, 128, (x) => {
      const gr = x.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 8, 128);
    }));
    lamp.beam = keep(new THREE.MeshBasicMaterial({ color: '#f3d6a0', map: beamTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.55, 1.9, len, 32, 1, true)), lamp.beam);
    beam.position.copy(mouth).add(aim).multiplyScalar(0.5);
    beam.quaternion.copy(q);
    beam.renderOrder = 3;
    scene.add(beam);
    lamp.dustMat = keep(new THREE.SpriteMaterial({ map: glow, color: '#b88a4e', transparent: true, opacity: 0, depthWrite: false }));
    for (let i = 0; i < 14; i++) {
      const t = 0.15 + ((i * 0.37) % 0.75), a = i * 2.39, r = (0.3 + 0.9 * t) * (0.25 + ((i * 0.53) % 0.7));
      const p = mouth.clone().lerp(aim, t).add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      const s = new THREE.Sprite(lamp.dustMat);
      s.scale.setScalar(0.05 + ((i * 0.31) % 0.04));
      s.position.copy(p);
      s.renderOrder = 4;
      scene.add(s);
      lamp.dust.push({ s, base: p, ph: i * 1.7 });
    }
  }

  // —— Bocal de vieux bijoux + balance de précision (station 1)
  const JAR: V3 = [-6.0, 0, 0.5];
  const SCALE_POS: V3 = [-4.5, 0, 1.9];
  /** Bijou qui glisse du bocal sur le plateau : `rest` = orientation finale (posé à plat), `turns` = tours entiers en vol. */
  type Item = { m: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; rest: THREE.Euler; turns: [number, number]; w: number };
  const weigh = { jar: null as unknown as THREE.Group, pan: null as unknown as THREE.Mesh, panY: 0, items: [] as Item[], draw: (_v: number, _stable: boolean) => {} };
  {
    const g = group(JAR, 0);
    weigh.jar = g;
    const pts = [[0, 0], [0.5, 0], [0.52, 0.06], [0.52, 1.0], [0.44, 1.12], [0.43, 1.2]].map(([r, y]) => new THREE.Vector2(r, y));
    const glass = keep(toon('#ffffff', { transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
    const jarMesh = mesh(new THREE.LatheGeometry(pts, 32), glass, [0, 0, 0], [0, 0, 0], { parent: g, outline: false, shadow: false });
    jarMesh.renderOrder = 2;
    mesh(new THREE.TorusGeometry(0.43, 0.025, 8, 32), M.creamDeep, [0, 1.2, 0], [Math.PI / 2, 0, 0], { parent: g, outline: false });
    mesh(new THREE.TorusGeometry(0.5, 0.02, 8, 32), M.creamDeep, [0, 0.03, 0], [Math.PI / 2, 0, 0], { parent: g, outline: false });
    // tas de vieux bijoux au fond
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = 0.12 + (i % 4) * 0.08;
      mesh(ringGeo(0.07 + (i % 3) * 0.025, 0.018), i % 3 ? M.paper : M.creamDeep, [Math.cos(a) * r, 0.06 + (i % 5) * 0.07, Math.sin(a) * r], [Math.PI / 2 + (i % 2) * 0.9, a, 0], { parent: g, outline: false });
    }
    // balance : socle, plateau, afficheur
    const s = group(SCALE_POS, -0.2);
    mesh(rbox(1.3, 0.32, 1.0, 0.06), M.paper, [0, 0.16, 0], [0, 0, 0], { parent: s });
    mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 24), M.creamDeep, [0, 0.33, -0.05], [0, 0, 0], { parent: s, outline: false });
    weigh.pan = mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 48), M.steel, [0, 0.37, -0.05], [0, 0, 0], { parent: s });
    weigh.panY = 0.37;
    const PAN_TOP = 0.39;
    const sc = document.createElement('canvas'); sc.width = 256; sc.height = 80;
    const sg = sc.getContext('2d')!;
    const st = keep(new THREE.CanvasTexture(sc)); st.colorSpace = THREE.SRGBColorSpace;
    let last = '';
    weigh.draw = (v: number, stable: boolean) => {
      const txt = `${v.toFixed(2).replace('.', ',')} g`;
      if (txt + stable === last) return;
      last = txt + stable;
      sg.fillStyle = C.ink; sg.fillRect(0, 0, 256, 80);
      sg.fillStyle = '#f6efe2'; sg.font = `500 46px ${F.mono}`; sg.textAlign = 'right'; sg.fillText(txt, 240, 58);
      // témoin de stabilité (petit rond), comme sur une vraie balance
      sg.fillStyle = stable ? '#7fd39a' : 'rgba(246,239,226,.18)'; sg.beginPath(); sg.arc(22, 40, 7, 0, 7); sg.fill();
      st.needsUpdate = true;
    };
    weigh.draw(0, true);
    mesh(new THREE.PlaneGeometry(0.62, 0.19), keep(new THREE.MeshBasicMaterial({ map: st })), [0.22, 0.17, 0.502], [0, 0, 0], { parent: s, outline: false, shadow: false });
    mesh(new THREE.CircleGeometry(0.05, 16), M.grenat, [-0.4, 0.17, 0.502], [0, 0, 0], { parent: s, outline: false, shadow: false });
    // les bijoux qui glissent du bocal sur le plateau (poids : 3,12 + 11,40 + 1,95 + 1,95 = 18,42 g)
    // Arrivée exprimée dans le repère de la balance, à plat sur le plateau : `lift` = demi-épaisseur posée.
    s.updateMatrixWorld(true);
    const pan = (dx: number, dz: number, lift: number) => s.localToWorld(new THREE.Vector3(dx, PAN_TOP + lift, -0.05 + dz));
    const FLAT = (yaw: number) => new THREE.Euler(Math.PI / 2, 0, yaw);
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, from: V3, to: THREE.Vector3, rest: THREE.Euler, w: number, turns: [number, number]) => {
      const m = mesh(geo, mat, from, [rest.x, rest.y, rest.z], { outline: false });
      weigh.items.push({ m, from: new THREE.Vector3(...from), to, rest, w, turns });
    };
    // bague (or) : tore couché, à plat
    mk(ringGeo(0.1, 0.028), M.paper, [JAR[0] + 0.12, 0.4, JAR[2] + 0.05], pan(-0.2, 0.12, 0.028), FLAT(0), 3.12, [1, 1]);
    // chaîne : maillons alternés, couchés puis sur la tranche, le long d'une courbe douce
    const chain = new THREE.Group();
    const LINK = 0.045, TUBE = 0.011, N = 11;
    const linkGeo = keep(new THREE.TorusGeometry(LINK, TUBE, 6, 16));
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), x = (u - 0.5) * 0.54, z = Math.sin(u * Math.PI * 1.4) * 0.06;
      const dir = Math.atan2(Math.cos(u * Math.PI * 1.4) * 0.06 * Math.PI * 1.4, 0.54);
      const l = new THREE.Mesh(linkGeo, M.steel);
      l.castShadow = true; l.receiveShadow = true;
      if (i % 2) { l.position.set(x, LINK, z); l.rotation.set(0, -dir, 0); } // sur la tranche
      else { l.position.set(x, 0, z); l.rotation.set(Math.PI / 2, 0, dir); } // à plat
      l.scale.set(1.35, 1, 1); // maillon ovale
      chain.add(l);
    }
    chain.position.set(JAR[0] - 0.02, 0.37, JAR[2] - 0.12);
    scene.add(chain);
    weigh.items.push({ m: chain, from: chain.position.clone(), to: pan(-0.02, -0.17, TUBE), rest: new THREE.Euler(0, -0.2 + 0.25, 0), w: 11.4, turns: [0, 1] });
    // boucles (paire) : petits anneaux couchés
    mk(ringGeo(0.06, 0.016), M.paper, [JAR[0] - 0.15, 0.39, JAR[2] + 0.14], pan(0.14, 0.14, 0.016), FLAT(0), 1.95, [1, 2]);
    mk(ringGeo(0.06, 0.016), M.paper, [JAR[0] + 0.2, 0.36, JAR[2] - 0.2], pan(0.27, 0.04, 0.016), FLAT(0), 1.95, [2, 1]);
  }

  // —— Chalumeau, creuset, lingotière, bloc de brasure (station 2)
  const MOLD: V3 = [-4.0, 0, -0.9];
  const melt = {
    crucible: null as unknown as THREE.Group, restPos: new THREE.Vector3(), restLip: new THREE.Vector3(), pourLip: new THREE.Vector3(),
    bead: null as unknown as THREE.Mesh, beadMat: null as unknown as THREE.MeshToonMaterial,
    scraps: [] as THREE.Mesh[], scrapMat: null as unknown as THREE.MeshToonMaterial,
    mold: null as unknown as THREE.Group,
    ingot: null as unknown as THREE.Mesh, ingotMat: null as unknown as THREE.MeshToonMaterial,
    stream: null as unknown as THREE.Mesh, streamMat: null as unknown as THREE.MeshBasicMaterial,
    splash: null as unknown as THREE.Sprite, splashMat: null as unknown as THREE.SpriteMaterial,
    flame: null as unknown as THREE.Group, flames: [] as THREE.Sprite[], sparks: [] as { s: THREE.Sprite; v: THREE.Vector3; t0: number }[],
    sparkMat: null as unknown as THREE.SpriteMaterial, moldTop: new THREE.Vector3(),
    steam: [] as { s: THREE.Sprite; m: THREE.SpriteMaterial; dx: number; dz: number; t0: number }[],
    light: null as unknown as THREE.PointLight,
    tag: null as unknown as THREE.Sprite, tagMat: null as unknown as THREE.SpriteMaterial, tagPos: new THREE.Vector3(),
  };
  /** Bec verseur du creuset (repère local) : pivot de la coulée. */
  const LIP = new THREE.Vector3(0.35, 0.34, 0);
  /** Lingot démoulé, posé devant la lingotière (repère de la lingotière). */
  const INGOT_IN = new THREE.Vector3(0, 0.2, 0), INGOT_OUT = new THREE.Vector3(0.1, 0.05, 0.56);
  const cA = new THREE.Color(C.paper), cB = new THREE.Color(C.gold), cC = new THREE.Color(HOT), cD = new THREE.Color(COOL);
  /** Chauffe 0..1 : blanc → or → orange ; refroidissement 0..1 : orange → or → acier. */
  const heatColor = (out: THREE.Color, h: number) => (h < 0.5 ? out.lerpColors(cA, cB, h / 0.5) : out.lerpColors(cB, cC, (h - 0.5) / 0.5));
  const coolColor = (out: THREE.Color, c: number) => (c < 0.4 ? out.lerpColors(cC, cB, c / 0.4) : out.lerpColors(cB, cD, (c - 0.4) / 0.6));
  {
    // bloc de brasure sombre : la lueur du métal s'y détache
    const blk = group([-5.4, 0, -1.6], 0.15);
    mesh(rbox(1.5, 0.28, 1.1, 0.04), M.deep, [0, 0.14, 0], [0, 0, 0], { parent: blk });
    const cr = group([-5.45, 0.28, -1.62], 0);
    melt.crucible = cr;
    melt.restPos.copy(cr.position);
    melt.restLip.copy(cr.position).add(LIP);
    const prof = [[0, 0], [0.22, 0], [0.3, 0.18], [0.36, 0.34], [0.31, 0.34], [0.25, 0.19], [0.17, 0.06], [0, 0.06]].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(prof, 32), keep(toon(C.paper, { side: THREE.DoubleSide })), [0, 0, 0], [0, 0, 0], { parent: cr });
    rod([-0.34, 0.26, 0], [-0.86, 0.4, 0], 0.03, M.ink, cr);
    // chutes et morceaux de chaîne dans le creuset : ils rougissent, s'affaissent et deviennent une goutte
    melt.scrapMat = keep(toon(C.paper, { emissive: new THREE.Color(0) }));
    ([[-0.07, 0.1, 0.04, 0.5, 0.07], [0.08, 0.11, -0.05, 1.7, 0.06], [0.02, 0.15, 0.08, 2.6, 0.05], [-0.04, 0.16, -0.07, 0.9, 0.055], [0.1, 0.13, 0.07, 2.1, 0.045]] as const).forEach(([x, y, z, r, rad]) => {
      const m = mesh(new THREE.TorusGeometry(rad, 0.014, 6, 14), melt.scrapMat, [x, y, z], [r, r * 1.3, 0], { parent: cr, outline: false });
      melt.scraps.push(m);
    });
    melt.beadMat = keep(toon(C.paper, { emissive: new THREE.Color(0) }));
    melt.bead = mesh(new THREE.SphereGeometry(0.2, 24, 14), melt.beadMat, [0, 0.1, 0], [0, 0, 0], { parent: cr, outline: false });
    melt.bead.scale.setScalar(0.001);
    // lingotière (fonte : sombre), rainure, lingot qui se remplit
    const mg = group(MOLD, 0.15);
    melt.mold = mg;
    mesh(rbox(1.2, 0.24, 0.62, 0.03), M.ink, [0, 0.12, 0], [0, 0, 0], { parent: mg });
    mesh(box(0.86, 0.01, 0.22), M.deep, [0, 0.242, 0], [0, 0, 0], { parent: mg, outline: false, shadow: false });
    melt.ingotMat = keep(toon(HOT, { emissive: new THREE.Color(HOT), emissiveIntensity: 0.9 }));
    melt.ingot = mesh(box(0.84, 0.1, 0.2), melt.ingotMat, [INGOT_IN.x, INGOT_IN.y, INGOT_IN.z], [0, 0, 0], { parent: mg });
    melt.ingot.visible = false;
    mg.updateMatrixWorld(true);
    melt.moldTop.copy(mg.localToWorld(new THREE.Vector3(-0.22, 0.25, 0)));
    // le bec vient se placer juste au-dessus du point de coulée
    melt.pourLip.set(melt.moldTop.x, melt.moldTop.y + 0.42, melt.moldTop.z);
    melt.tagPos.copy(mg.localToWorld(INGOT_OUT.clone())).add(new THREE.Vector3(0.55, 0.5, 0.05));
    melt.streamMat = keep(new THREE.MeshBasicMaterial({ color: '#ffb25e' }));
    melt.stream = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 0.7, 1, 10, 1, true)), melt.streamMat);
    melt.stream.visible = false;
    melt.stream.renderOrder = 2;
    scene.add(melt.stream);
    melt.splashMat = keep(new THREE.SpriteMaterial({ map: glow, color: HOT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    melt.splash = new THREE.Sprite(melt.splashMat);
    melt.splash.position.copy(melt.moldTop).add(new THREE.Vector3(0, 0.02, 0));
    melt.splash.renderOrder = 6;
    scene.add(melt.splash);
    // lueur du métal chaud : une seule lumière ponctuelle, éteinte au repos
    melt.light = new THREE.PointLight(HOT, 0, 3, 2);
    melt.light.position.copy(melt.restPos).add(new THREE.Vector3(0, 0.5, 0));
    scene.add(melt.light);
    // chalumeau sur son support, pointé vers le creuset
    const tip = new THREE.Vector3(-6.05, 0.62, -2.15);
    const torch = new THREE.Group();
    torch.position.copy(tip);
    scene.add(torch);
    torch.lookAt(-5.45, 0.42, -1.62);
    mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.32, 12).rotateX(Math.PI / 2), M.steel, [0, 0, -0.16], [0, 0, 0], { parent: torch });
    mesh(new THREE.CylinderGeometry(0.075, 0.08, 1.0, 16).rotateX(Math.PI / 2), M.grenat, [0, 0, -0.82], [0, 0, 0], { parent: torch });
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), M.ink, [0, 0.1, -0.5], [0, 0, 0], { parent: torch, outline: false });
    torch.updateMatrixWorld(true);
    const end = torch.localToWorld(new THREE.Vector3(0, 0, -1.32)), mid = torch.localToWorld(new THREE.Vector3(0, 0, -0.9));
    rod([mid.x, 0, mid.z], [mid.x, mid.y - 0.08, mid.z], 0.04, M.ink);
    mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 20), M.ink, [mid.x, 0.03, mid.z], [0, 0, 0], { outline: false });
    const hose = new THREE.CatmullRomCurve3([end, end.clone().add(new THREE.Vector3(-0.4, -0.25, -0.3)), new THREE.Vector3(end.x - 0.9, 0.04, end.z - 0.8), new THREE.Vector3(end.x - 0.6, 0.04, -5.0)]);
    mesh(new THREE.TubeGeometry(hose, 40, 0.035, 6), M.ink, [0, 0, 0], [0, 0, 0], { outline: false });
    // flamme : dard bleuté au cœur, puis or et orange, le long de l'axe de la buse
    melt.flame = new THREE.Group();
    torch.add(melt.flame);
    ([[0.05, 0.08, '#cfe2ff'], [0.11, 0.12, '#fff7e8'], [0.2, 0.2, '#ffe1a6'], [0.3, 0.28, C.gold], [0.42, 0.34, HOT]] as const).forEach(([z, sc, colr]) => {
      const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: colr, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));
      sp.position.set(0, 0, z); sp.scale.setScalar(sc); sp.renderOrder = 5;
      sp.userData.s = sc;
      melt.flame.add(sp);
      melt.flames.push(sp);
    });
    melt.flame.visible = false;
    // étincelles au point d'impact : nombre limité selon la machine (docs/8 §6)
    const N = soft ? 0 : touch ? 12 : 36;
    melt.sparkMat = keep(new THREE.SpriteMaterial({ map: glow, color: C.gold, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    for (let i = 0; i < N; i++) {
      const sp = new THREE.Sprite(melt.sparkMat);
      sp.visible = false; sp.renderOrder = 6;
      const a = i * 2.399, up = 0.7 + ((i * 0.61) % 0.8);
      melt.sparks.push({ s: sp, v: new THREE.Vector3(Math.cos(a) * (0.35 + (i % 5) * 0.1), up * 1.4, Math.sin(a) * (0.3 + (i % 3) * 0.12)), t0: (i / Math.max(1, N)) * 0.85 });
      scene.add(sp);
    }
    // vapeur au refroidissement : quelques bouffées qui montent du lingot
    const NS = soft ? 0 : 7;
    for (let i = 0; i < NS; i++) {
      const m = keep(new THREE.SpriteMaterial({ map: glow, color: '#ffffff', transparent: true, depthWrite: false, opacity: 0 }));
      const sp = new THREE.Sprite(m);
      sp.visible = false; sp.renderOrder = 5;
      scene.add(sp);
      melt.steam.push({ s: sp, m, dx: (((i * 0.37) % 1) - 0.5) * 0.6, dz: (((i * 0.71) % 1) - 0.5) * 0.12, t0: i * 0.2 });
    }
    // étiquette du lingot : apparaît une fois démoulé (poids et perte au feu, comme dans l'app)
    const Mv = DEMO.melt;
    const tagTex = keep(canvasTex(360, 168, (x) => {
      x.fillStyle = 'rgba(90,24,32,.18)'; rr(x, 6, 10, 348, 152, 14); x.fill();
      x.fillStyle = '#ffffff'; rr(x, 2, 2, 348, 152, 14); x.fill();
      x.strokeStyle = '#ecd3cf'; x.lineWidth = 2; rr(x, 2, 2, 348, 152, 14); x.stroke();
      x.fillStyle = C.grenat; x.font = `500 19px ${F.mono}`; x.fillText(`LINGOT · FONTE N° ${Mv.number}`, 24, 42);
      x.fillStyle = C.ink; x.font = `600 50px ${F.sans}`; x.fillText(Mv.output.grams, 24, 98);
      x.fillStyle = '#8a7773'; x.font = `400 19px ${F.sans}`; x.fillText(`${Mv.output.metal} · perte au feu ${Mv.loss.grams} (${Mv.loss.pct})`, 24, 134);
    }, 2));
    melt.tagMat = keep(new THREE.SpriteMaterial({ map: tagTex, transparent: true, opacity: 0, depthWrite: false }));
    melt.tag = new THREE.Sprite(melt.tagMat);
    melt.tag.scale.set(0.95, 0.95 * (168 / 360), 1);
    melt.tag.position.copy(melt.tagPos);
    melt.tag.renderOrder = 7;
    melt.tag.visible = false;
    scene.add(melt.tag);
  }

  // —— Laminoir à manivelle (station 3)
  const roll = { crank: null as unknown as THREE.Group, ingot: null as unknown as THREE.Mesh };
  /** Lingot posé sur l'établi derrière le laminoir, puis la plaque posée devant (repère du laminoir). */
  const ROLL_IN = { z: -1.3, y: 0.06 }, ROLL_OUT = { z: 1.4, y: 0.024 }, ROLL_GAP = { y: 0.85, z: 0.95 };
  {
    const g = group([4.9, 0, -1.6], -0.45);
    mesh(rbox(1.8, 0.14, 1.3, 0.03), M.ink, [0, 0.07, 0], [0, 0, 0], { parent: g });
    ([-0.6, 0.6] as const).forEach((x) => mesh(rbox(0.2, 1.5, 1.0, 0.03), M.grenat, [x, 0.89, 0], [0, 0, 0], { parent: g }));
    mesh(rbox(1.44, 0.22, 1.0, 0.03), M.grenat, [0, 1.74, 0], [0, 0, 0], { parent: g });
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 12), M.steel, [0, 2.0, 0], [0, 0, 0], { parent: g });
    mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 24), M.ink, [0, 2.2, 0], [Math.PI / 2, 0, 0], { parent: g, outline: false });
    ([0.6, 1.1] as const).forEach((y) => mesh(new THREE.CylinderGeometry(0.23, 0.23, 1.0, 28), M.steel, [0, y, 0], [0, 0, Math.PI / 2], { parent: g }));
    // manivelle (côté droit), tourne autour de l'axe x
    const crank = group([0.78, 0.85, 0], 0, g);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 12), M.steel, [0, 0, 0], [0, 0, Math.PI / 2], { parent: crank });
    mesh(box(0.08, 0.7, 0.08), M.ink, [0.1, 0.33, 0], [0, 0, 0], { parent: crank });
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 12), M.cream, [0.26, 0.66, 0], [0, 0, Math.PI / 2], { parent: crank });
    roll.crank = crank;
    // lingot (issu de la fonte) : posé sur l'établi, passe entre les rouleaux, ressort en plaque posée devant
    roll.ingot = mesh(box(0.22, 0.12, 0.5), M.silver, [0, ROLL_IN.y, ROLL_IN.z], [0, 0, 0], { parent: g });
  }

  // —— Triboulet + bague + maillet, scie à la cheville (station 4)
  const TRIB: V3 = [3.4, 0, 3.6];
  const ring = {
    ring: null as unknown as THREE.Mesh, mallet: null as unknown as THREE.Group, saw: null as unknown as THREE.Group,
    scraps: [] as { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t0: number; r: number }[],
  };
  const RING_SEAT = 0.63;
  const RING_REST = new THREE.Vector3(-0.62, 0.035, 0.32), RING_TOP = new THREE.Vector3(0, 1.85, 0), RING_SEATED = new THREE.Vector3(0, RING_SEAT, 0);
  {
    const g = group(TRIB, 0);
    mesh(rbox(0.72, 0.18, 0.72, 0.03), M.cream, [0, 0.09, 0], [0, 0, 0], { parent: g });
    mesh(new THREE.ConeGeometry(0.22, 1.4, 32), M.steel, [0, 0.18 + 0.7, 0], [0, 0, 0], { parent: g });
    ring.ring = mesh(ringGeo(0.17, 0.035), M.paper, [0, RING_SEAT, 0], [Math.PI / 2, 0, 0], { parent: g });
    // maillet : pivot dans la main (bout du manche), tête en bout
    const ml = new THREE.Group();
    scene.add(ml);
    rod([0, 0, 0], [-0.82, 0, 0], 0.035, M.cream, ml);
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 20), M.creamDeep, [-0.95, 0, 0], [Math.PI / 2, 0, 0], { parent: ml });
    ring.mallet = ml;
    // plaque d'argent sur la cheville, scie de bijoutier dans l'échancrure
    mesh(box(0.5, 0.02, 0.36), M.steel, [PIN_X - 0.12, 0.13, BENCH_FRONT + 0.55], [0, 0.1, 0]);
    const saw = group([PIN_X, 0.13, BENCH_FRONT + 0.6], 0);
    mesh(box(0.012, 1.1, 0.012), M.ink, [0, 0.1, 0], [0, 0, 0], { parent: saw, outline: false });
    rod([0, 0.65, 0], [0, 0.65, -0.72], 0.025, M.grenat, saw);
    rod([0, 0.65, -0.72], [0, -0.45, -0.72], 0.025, M.grenat, saw);
    rod([0, -0.45, -0.72], [0, -0.45, 0], 0.025, M.grenat, saw);
    rod([0, -0.45, 0], [0, -0.95, 0], 0.06, M.cream, saw);
    ring.saw = saw;
    // copeaux : tombent de la cheville sur la peau
    for (let i = 0; i < 6; i++) {
      const fx = PIN_X + (i - 2.5) * 0.06, fz = BENCH_FRONT + 0.6 + ((i * 0.37) % 0.2) - 0.1;
      const tx = PIN_X + (i - 2.5) * 0.16, tz = BENCH_FRONT + 0.8 + ((i * 0.53) % 0.5);
      const m = mesh(box(0.06, 0.02, 0.04), M.steel, [fx, 0.1, fz], [0, i, 0], { outline: false });
      m.visible = false;
      ring.scraps.push({ m, from: new THREE.Vector3(fx, 0.1, fz), to: new THREE.Vector3(tx, skinAt(tx, tz) + 0.02, tz), t0: 2.35 + i * 0.14, r: i * 1.3 });
    }
  }
  const MALLET_REST = { pos: new THREE.Vector3(4.65, 0.13, 4.05), rz: 0, ry: 0.35 };
  const MALLET_HOLD = { pos: new THREE.Vector3(TRIB[0] + 1.18, 1.05, TRIB[2]), rz: 0, ry: 0 };
  ring.mallet.position.copy(MALLET_REST.pos); ring.mallet.rotation.set(0, MALLET_REST.ry, 0);

  // —— Plateau de bijoux finis + étiquettes QR (station 5)
  // avancé vers le bord de l'établi : un vrai écart avec le téléphone posé derrière
  const TRAY: V3 = [-1.6, 0, 3.4];
  const scan = { tray: null as unknown as THREE.Group, beam: null as unknown as THREE.Mesh, beamMat: null as unknown as THREE.MeshBasicMaterial, fan: null as unknown as THREE.Mesh, fanMat: null as unknown as THREE.MeshBasicMaterial, checks: [] as { m: THREE.Mesh; x: number }[] };
  const ITEMS = [[-0.85, -0.42], [0, -0.42], [0.85, -0.42], [-0.85, 0.42], [0, 0.42], [0.85, 0.42]] as const;
  {
    const g = group(TRAY, 0.06);
    scan.tray = g;
    mesh(rbox(2.8, 0.06, 1.8, 0.02), M.cream, [0, 0.03, 0], [0, 0, 0], { parent: g });
    mesh(box(2.64, 0.012, 1.64), M.deep, [0, 0.066, 0], [0, 0, 0], { parent: g, outline: false, shadow: false });
    ([[0, 0.89, 2.8, 0.02], [0, -0.89, 2.8, 0.02], [1.39, 0, 0.02, 1.8], [-1.39, 0, 0.02, 1.8]] as const).forEach(([x, z, w, d]) => mesh(box(w, 0.13, d), M.cream, [x, 0.1, z], [0, 0, 0], { parent: g }));
    // étiquettes : un atlas de 6 cellules (réf., QR, prix)
    const D = DEMO.deposit.pieces;
    const atlas = keep(canvasTex(768, 168, (x) => {
      for (let i = 0; i < 6; i++) {
        const cx = i * 128;
        x.fillStyle = '#ffffff'; x.fillRect(cx, 0, 128, 168);
        x.strokeStyle = '#e2d7d2'; x.lineWidth = 2; x.strokeRect(cx + 1, 1, 126, 166);
        drawQr(x, cx + 22, 14, 84, i + 3);
        x.fillStyle = C.ink; x.font = `500 17px ${F.mono}`; x.textAlign = 'center';
        x.fillText(D[i % D.length]!.ref, cx + 64, 124);
        x.fillStyle = C.grenat; x.font = `600 19px ${F.sans}`; x.fillText(D[i % D.length]!.price, cx + 64, 152);
      }
    }));
    const labelMat = keep(new THREE.MeshToonMaterial({ map: atlas, gradientMap: grad }));
    const tickMat = keep(new THREE.MeshBasicMaterial({ map: tickTex, transparent: true, depthWrite: false }));
    const tickGeo = keep(new THREE.PlaneGeometry(0.17, 0.17));
    ITEMS.forEach(([x, z], i) => {
      // bijou
      if (i % 3 === 0) mesh(ringGeo(0.14, 0.03), M.paper, [x - 0.12, 0.2, z], [0, 0.3, 0], { parent: g });
      else if (i % 3 === 1) mesh(ringGeo(0.24, 0.035), M.paper, [x - 0.12, 0.1, z], [Math.PI / 2, 0, 0], { parent: g });
      else {
        mesh(new THREE.SphereGeometry(0.07, 14, 10), M.paper, [x - 0.12, 0.13, z + 0.08], [0, 0, 0], { parent: g, outline: false });
        mesh(new THREE.TorusGeometry(0.2, 0.008, 6, 32, Math.PI * 1.2), M.steel, [x - 0.12, 0.08, z - 0.08], [Math.PI / 2, 0, -0.5], { parent: g, outline: false });
      }
      // étiquette QR posée à côté
      const lg = new THREE.PlaneGeometry(0.24, 0.32);
      const uv = lg.attributes.uv!;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 6);
      mesh(lg, labelMat, [x + 0.24, 0.076, z + 0.05], [-Math.PI / 2, 0, 0.12], { parent: g, outline: false, shadow: false });
      const ck = mesh(tickGeo, tickMat, [x + 0.34, 0.11, z - 0.06], [-Math.PI / 2, 0, 0], { parent: g, outline: false, shadow: false });
      ck.scale.setScalar(0.001);
      ck.renderOrder = 4;
      scan.checks.push({ m: ck, x: x + 0.24 });
    });
    // rayon du scan (ligne grenat qui balaie le plateau) et éventail translucide
    scan.beamMat = keep(new THREE.MeshBasicMaterial({ color: C.grenat, transparent: true, opacity: 0, depthWrite: false }));
    scan.beam = mesh(box(0.025, 0.01, 1.7), scan.beamMat, [-1.3, 0.09, 0], [0, 0, 0], { parent: g, outline: false, shadow: false });
    scan.beam.renderOrder = 4;
    scan.fanMat = keep(new THREE.MeshBasicMaterial({ color: C.grenat, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    const fan = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0, -0.85, 0, 0, 0.85], 3));
    scan.fan = new THREE.Mesh(keep(fan), scan.fanMat);
    scan.fan.renderOrder = 3;
    g.add(scan.fan);
  }

  // —— Coin photo (station 11) : fond papier courbé, bague « Lices » (argent, grenat) sur son présentoir.
  // Le téléphone vient la photographier sous quatre angles, l'écran de la fiche se remplit.
  const PHOTO: V3 = [-1.9, 0, -0.1];
  const PHOTO_RY = 0.32;
  const shoot = { paper: null as unknown as THREE.MeshToonMaterial, ring: null as unknown as THREE.MeshToonMaterial, flash: null as unknown as THREE.SpriteMaterial, flashS: null as unknown as THREE.Sprite, ringAt: new THREE.Vector3() };
  {
    const g = group(PHOTO, PHOTO_RY);
    shoot.paper = keep(toon(C.paper, { side: THREE.DoubleSide }));
    const L1 = 0.62, R = 0.42, L2 = (Math.PI / 2) * R, L3 = 0.78, LT = L1 + L2 + L3;
    const sweep = new ParametricGeometry((u: number, v: number, t: THREE.Vector3) => {
      const d = v * LT, x = mix(-0.78, 0.78, u);
      if (d < L1) return t.set(x, 0.012, 0.5 - d);
      if (d < L1 + L2) { const a = (d - L1) / R; return t.set(x, 0.012 + R - R * Math.cos(a), -0.12 - R * Math.sin(a)); }
      return t.set(x, 0.012 + R + (d - L1 - L2), -0.54);
    }, 10, 24);
    mesh(sweep, shoot.paper, [0, 0, 0], [0, 0, 0], { parent: g, outline: false });
    // support du fond (planchette crème) et deux pinces
    mesh(box(1.62, 1.26, 0.05), M.cream, [0, 0.63, -0.6], [0, 0, 0], { parent: g });
    ([-0.62, 0.62] as const).forEach((x) => mesh(box(0.1, 0.12, 0.12), M.ink, [x, 1.2, -0.56], [0, 0, 0], { parent: g, outline: false }));
    // présentoir + bague debout, face à l'objectif
    mesh(rbox(0.36, 0.1, 0.24, 0.03), M.cream, [0, 0.062, 0.08], [0, 0, 0], { parent: g });
    shoot.ring = keep(toon('#eef0f3'));
    mesh(new THREE.TorusGeometry(0.2, 0.036, 12, 40), shoot.ring, [0, 0.35, 0.08], [0, 0, 0], { parent: g });
    mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.07, 14), shoot.ring, [0, 0.605, 0.08], [0, 0, 0], { parent: g, outline: false });
    mesh(new THREE.OctahedronGeometry(0.075, 1), M.grenat, [0, 0.665, 0.08], [0, 0.4, 0], { parent: g });
    g.updateMatrixWorld(true);
    g.localToWorld(shoot.ringAt.set(0, 0.38, 0.08));
    // éclair du flash : lueur additive à l'objectif, le fond et la bague s'éclairent
    shoot.flash = keep(new THREE.SpriteMaterial({ map: glow, color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    shoot.flashS = new THREE.Sprite(shoot.flash);
    shoot.flashS.scale.setScalar(0.75);
    shoot.flashS.renderOrder = 6;
    shoot.flashS.visible = false;
    scene.add(shoot.flashS);
  }

  // —— Boîte de dépôt kraft + bon (station 6)
  const BOX: V3 = [5.0, 0, 2.7];
  const depot = { lid: null as unknown as THREE.Group, items: [] as { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3 }[], slip: null as unknown as THREE.Mesh, slipFrom: new THREE.Vector3() };
  const LID_OPEN = -1.95;
  {
    const g = group(BOX, -0.3);
    const label = keep(canvasTex(420, 140, (x) => {
      x.fillStyle = C.cream; x.fillRect(0, 0, 420, 140);
      x.fillStyle = '#ffffff'; x.save(); x.translate(210, 70); x.rotate(-0.03); x.fillRect(-150, -42, 300, 84);
      x.fillStyle = C.ink; x.font = `700 46px ${F.hand}`; x.textAlign = 'center'; x.fillText(DEMO.deposit.shop, 0, 4);
      x.fillStyle = C.grenat; x.font = `600 30px ${F.hand}`; x.fillText('dépôt · 14 pièces', 0, 36); x.restore();
    }));
    const front = keep(new THREE.MeshToonMaterial({ map: label, gradientMap: grad }));
    mesh(box(1.4, 0.46, 1.0), [M.cream, M.cream, M.deep, M.cream, front, M.cream], [0, 0.23, 0], [0, 0, 0], { parent: g });
    const lid = group([0, 0.46, -0.5], 0, g);
    lid.rotation.x = LID_OPEN;
    mesh(box(1.48, 0.1, 1.08), M.cream, [0, 0.05, 0.53], [0, 0, 0], { parent: lid });
    depot.lid = lid;
    ([[-0.4, 0], [0, 1], [0.4, 2]] as const).forEach(([x, k]) => {
      const geo = k === 1 ? ringGeo(0.12, 0.03) : k === 0 ? ringGeo(0.09, 0.025) : new THREE.SphereGeometry(0.06, 12, 8);
      const from = new THREE.Vector3(x - 0.1, 0.06, 1.0), to = new THREE.Vector3(x * 0.8, 0.5, 0.05);
      const m = mesh(geo, M.paper, [from.x, from.y, from.z], [Math.PI / 2, 0, 0], { parent: g, outline: false });
      depot.items.push({ m, from, to });
    });
    const slipTex = keep(canvasTex(360, 240, (x) => {
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 360, 240);
      x.fillStyle = C.grenat; x.font = `600 18px ${F.mono}`; x.fillText('BON DE DÉPÔT', 24, 40);
      x.fillStyle = C.ink; x.font = `600 24px ${F.sans}`; x.fillText(DEMO.deposit.ref.replace('Dépôt ', ''), 24, 78);
      x.fillStyle = '#5b4a47'; x.font = `400 18px ${F.sans}`;
      x.fillText(`${DEMO.deposit.shop} · ${DEMO.deposit.city}`, 24, 110);
      x.fillText(`14 pièces · ${DEMO.deposit.value}`, 24, 136);
      x.fillStyle = '#e2d7d2'; x.fillRect(24, 190, 130, 2); x.fillRect(200, 190, 130, 2);
      x.fillStyle = '#8a7773'; x.font = `400 14px ${F.sans}`; x.fillText('L’atelier', 24, 214); x.fillText('La boutique', 200, 214);
      x.strokeStyle = C.ink; x.lineWidth = 2; x.beginPath(); x.moveTo(30, 180); x.bezierCurveTo(60, 150, 80, 200, 120, 168); x.stroke();
    }));
    depot.slip = mesh(new THREE.PlaneGeometry(0.9, 0.6), keep(new THREE.MeshToonMaterial({ map: slipTex, gradientMap: grad, side: THREE.DoubleSide })), [0.2, 1.6, 0.6], [-Math.PI / 2, 0, 0.3], { parent: g, outline: false });
    depot.slip.visible = false;
    // départ du bon : loin à gauche de la vue de la station 6, hors champ (repère de la boîte)
    const cam = STATIONS[6]!;
    const fwd = new THREE.Vector3(...cam.target).sub(new THREE.Vector3(...cam.pos)).setY(0).normalize();
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x); // gauche de l'écran
    g.updateMatrixWorld(true);
    g.worldToLocal(depot.slipFrom.set(...cam.target).addScaledVector(left, 7).setY(1.9));
  }

  // —— Registre « Livre de police » + poinçon de maître (station 7)
  const BOOK: V3 = [2.4, 0, 0.3];
  const book = { cover: null as unknown as THREE.Group, line: null as unknown as THREE.Mesh, punch: null as unknown as THREE.Group, mark: null as unknown as THREE.MeshBasicMaterial, root: null as unknown as THREE.Group };
  const PAGE_TOP = 0.235;
  const PUNCH_REST = new THREE.Vector3(1.3, 0.38, 0.75), PUNCH_UP = new THREE.Vector3(0.42, 0.95, 0.62), PUNCH_HIT = new THREE.Vector3(0.42, PAGE_TOP + 0.375, 0.62);
  {
    const g = group(BOOK, -0.12);
    book.root = g;
    mesh(box(1.7, 0.05, 2.2), M.grenat, [0, 0.025, 0], [0, 0, 0], { parent: g });
    // page de droite : registre déjà tenu (lignes imprimées par l'app)
    const rows = [...DEMO.registry].slice(1).reverse();
    const page = keep(canvasTex(480, 640, (x) => {
      x.fillStyle = '#fffdf9'; x.fillRect(0, 0, 480, 640);
      x.fillStyle = C.grenat; x.font = `600 22px ${F.sans}`; x.fillText('Livre de police', 28, 50);
      x.fillStyle = '#8a7773'; x.font = `400 15px ${F.mono}`; x.fillText(`${DEMO.atelier} · déc. 2026`, 28, 76);
      x.fillStyle = '#e8dcd6';
      for (let i = 0; i < 13; i++) x.fillRect(28, 112 + i * 38, 424, 1);
      x.fillStyle = '#8a7773'; x.font = `500 12px ${F.mono}`;
      ['N°', 'DATE', 'DÉSIGNATION', 'POIDS'].forEach((h, i) => x.fillText(h, [28, 112, 176, 392][i]!, 104));
      rows.forEach((r, i) => {
        const y = 140 + i * 38;
        x.fillStyle = C.ink; x.font = `400 13px ${F.mono}`;
        x.fillText(r.n.slice(5), 28, y); x.fillText(r.date, 112, y);
        x.font = `400 14px ${F.sans}`; x.fillText(`${r.kind} · ${r.metal}`, 176, y);
        x.font = `400 13px ${F.mono}`; x.fillText(r.grams, 392, y);
      });
    }));
    const pages = keep(new THREE.MeshToonMaterial({ map: page, gradientMap: grad }));
    mesh(box(1.6, 0.18, 2.1), [M.paper, M.paper, pages, M.paper, M.paper, M.paper], [0.02, 0.14, 0], [0, 0, 0], { parent: g });
    // la nouvelle ligne : s'écrit de gauche à droite (plan ancré à gauche)
    const line = keep(canvasTex(480, 40, (x) => {
      x.fillStyle = '#fffdf9'; x.fillRect(0, 0, 480, 40);
      const r = DEMO.registry[0];
      x.fillStyle = C.grenat; x.font = `500 13px ${F.mono}`;
      x.fillText(r.n.slice(5), 28, 26); x.fillText(r.date, 112, 26);
      x.font = `500 14px ${F.sans}`; x.fillText(`${r.kind} n° 12 · ${r.metal}`, 176, 26);
      x.font = `500 13px ${F.mono}`; x.fillText(r.grams, 392, 26);
    }));
    const lineGeo = new THREE.PlaneGeometry(1.6, 1.6 * (40 / 480)).translate(0.8, 0, 0);
    // rang libre sous les lignes existantes (y canvas ≈ 140 + 5 × 38 − 12)
    const rowZ = -1.05 + ((140 + rows.length * 38 - 12) / 640) * 2.1;
    book.line = mesh(lineGeo, keep(new THREE.MeshBasicMaterial({ map: line })), [0.02 - 0.8, PAGE_TOP + 0.002, rowZ], [-Math.PI / 2, 0, 0], { parent: g, outline: false, shadow: false });
    book.line.scale.x = 0.001;
    book.line.visible = false;
    // couverture articulée au dos (gauche) : s'ouvre vers la gauche
    const title = keep(canvasTex(512, 660, (x) => {
      x.fillStyle = C.grenat; x.fillRect(0, 0, 512, 660);
      x.strokeStyle = '#c9a0a5'; x.lineWidth = 3; x.strokeRect(36, 36, 440, 588);
      x.fillStyle = '#f6efe2'; x.textAlign = 'center';
      x.font = `500 26px ${F.mono}`; x.fillText('REGISTRE', 256, 210);
      x.font = `600 50px ${F.sans}`; x.fillText('Livre de police', 256, 280);
      x.font = `400 30px ${F.sans}`; x.fillText('2026', 256, 336);
      logo(x, 226, 420, 60, '#f6efe2');
    }));
    const titleMat = keep(new THREE.MeshToonMaterial({ map: title, gradientMap: grad }));
    const cover = group([-0.85, 0.255, 0], 0, g);
    mesh(box(1.7, 0.05, 2.2), [M.grenat, M.grenat, titleMat, M.cream, M.grenat, M.grenat], [0.85, 0, 0], [0, 0, 0], { parent: cover });
    book.cover = cover;
    // poinçon de maître : marque en losange (initiales + symbole)
    const markTex = keep(canvasTex(160, 120, (x) => {
      x.strokeStyle = C.grenatDeep; x.fillStyle = C.grenatDeep; x.lineWidth = 6;
      x.beginPath(); x.moveTo(80, 8); x.lineTo(152, 60); x.lineTo(80, 112); x.lineTo(8, 60); x.closePath(); x.stroke();
      x.font = `700 36px ${F.sans}`; x.textAlign = 'center'; x.fillText(DEMO.initials, 80, 72);
    }));
    book.mark = keep(new THREE.MeshBasicMaterial({ map: markTex, transparent: true, opacity: 0, depthWrite: false }));
    const mk = mesh(new THREE.PlaneGeometry(0.24, 0.18), book.mark, [PUNCH_HIT.x, PAGE_TOP + 0.004, PUNCH_HIT.z], [-Math.PI / 2, 0, 0], { parent: g, outline: false, shadow: false });
    mk.renderOrder = 4;
    const punch = group([PUNCH_REST.x, PUNCH_REST.y, PUNCH_REST.z], 0, g);
    mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.75, 16), M.steel, [0, 0, 0], [0, 0, 0], { parent: punch });
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 16), M.ink, [0, 0.38, 0], [0, 0, 0], { parent: punch });
    book.punch = punch;
  }

  // —— Mur : panneau à outils (scie, cisaille, pinces, limes) et notes
  {
    const g = group([3.8, 3.5, -5.36], 0);
    const peg = keep(canvasTex(480, 280, (x) => {
      x.fillStyle = C.cream; x.fillRect(0, 0, 480, 280);
      x.fillStyle = '#d8c8b3';
      for (let r = 0; r < 9; r++) for (let c = 0; c < 16; c++) { x.beginPath(); x.arc(15 + c * 30, 15 + r * 30, 3, 0, 7); x.fill(); }
    }));
    mesh(box(4.8, 2.8, 0.05), [M.cream, M.cream, M.cream, M.cream, keep(new THREE.MeshToonMaterial({ map: peg, gradientMap: grad })), M.cream], [0, 0, 0], [0, 0, 0], { parent: g });
    // limes
    ([-1.9, -1.65, -1.4] as const).forEach((x, i) => { mesh(box(0.07, 1.3 - i * 0.12, 0.03), M.steel, [x, -0.1, 0.06], [0, 0, 0.04 * (i - 1)], { parent: g }); mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 10), M.cream, [x, 0.75 - i * 0.06, 0.07], [0, 0, 0], { parent: g }); });
    // pinces (deux branches en V)
    ([-0.7, -0.2] as const).forEach((x, i) => {
      mesh(box(0.06, 1.1, 0.03), i ? M.grenat : M.ink, [x - 0.08, -0.2, 0.06], [0, 0, 0.12], { parent: g });
      mesh(box(0.06, 1.1, 0.03), i ? M.grenat : M.ink, [x + 0.08, -0.2, 0.06], [0, 0, -0.12], { parent: g });
    });
    // cisaille
    mesh(box(0.08, 1.4, 0.03), M.ink, [0.55, -0.1, 0.06], [0, 0, 0.18], { parent: g });
    mesh(box(0.08, 1.4, 0.03), M.ink, [0.75, -0.1, 0.06], [0, 0, -0.18], { parent: g });
    // scie de rechange
    rod([1.3, 0.9, 0.06], [2.1, 0.9, 0.06], 0.025, M.grenat, g);
    rod([2.1, 0.9, 0.06], [2.1, -0.4, 0.06], 0.025, M.grenat, g);
    rod([2.1, -0.4, 0.06], [1.3, -0.4, 0.06], 0.025, M.grenat, g);
    mesh(box(0.01, 1.3, 0.01), M.ink, [1.3, 0.25, 0.06], [0, 0, 0], { parent: g, outline: false });
    const note = (lines: string[], color: string, pos: V3, rot: number) => {
      const t = keep(canvasTex(400, 400, (x) => {
        x.fillStyle = color; x.fillRect(0, 0, 400, 400);
        x.fillStyle = C.ink; x.font = `600 54px ${F.hand}`;
        lines.forEach((l, i) => x.fillText(l, 34, 110 + i * 70));
      }));
      const m = mesh(box(1.4, 1.4, 0.02), keep(new THREE.MeshToonMaterial({ map: t, gradientMap: grad })), pos, [0, 0, rot]);
      mesh(new THREE.SphereGeometry(0.06, 12, 8), M.grenat, [0, 0.58, 0.04], [0, 0, 0], { parent: m, outline: false });
    };
    note(['Marché de Noël', 'sam. 13 déc.', '42 pièces'], '#ffffff', [-4.6, 3.6, -5.35], 0.05);
    note(['Fonte n° 12', 'argent 925'], C.cream, [-2.8, 4.1, -5.35], -0.04);
  }

  // —— Plante
  {
    const g = group([8.2, 0, -3.7]);
    mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.8, 24), M.paper, [0, 0.4, 0], [0, 0, 0], { parent: g });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = mesh(new THREE.SphereGeometry(0.42, 12, 8), i % 2 ? M.grenat : M.deep, [Math.cos(a) * 0.35, 1.2 + (i % 3) * 0.25, Math.sin(a) * 0.35], [0.4 * Math.sin(a), a, 0.6 * Math.cos(a)], { parent: g });
      leaf.scale.set(0.45, 1.25, 0.18);
    }
  }

  // —— Ombres de contact : plans dégradés posés sous les objets (ancrage, aucun coût d'éclairage)
  let phoneShadow: THREE.Mesh;
  {
    const blob = (rect: boolean) => {
      const t = keep(canvasTex(128, 128, (x) => {
        if (rect) {
          for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(90,24,32,0.07)'; rr(x, 4 + i * 2.4, 4 + i * 2.4, 120 - i * 4.8, 120 - i * 4.8, 26 - i); x.fill(); }
        } else {
          const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
          gr.addColorStop(0, 'rgba(90,24,32,1)'); gr.addColorStop(0.55, 'rgba(90,24,32,0.55)'); gr.addColorStop(1, 'rgba(90,24,32,0)');
          x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
        }
      }));
      return keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.5 }));
    };
    const RECT = blob(true), ROUND = blob(false);
    const quad = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const contact = (mat: THREE.Material, x: number, z: number, w: number, d: number, rotY = 0, y = 0.002) => {
      const m = new THREE.Mesh(quad, mat);
      m.position.set(x, y, z); m.rotation.y = rotY; m.scale.set(w, 1, d);
      m.renderOrder = 1;
      scene.add(m);
      return m;
    };
    contact(RECT, 0, -2.4, 4.1, 2.9); // portable
    phoneShadow = contact(RECT.clone(), PHONE_REST.x, PHONE_REST.z, 1.25, 2.05, PHONE_REST.ry);
    keep(phoneShadow.material as THREE.Material);
    contact(ROUND, JAR[0], JAR[2], 1.5, 1.5); // bocal
    contact(RECT, SCALE_POS[0], SCALE_POS[2], 1.6, 1.3, -0.2); // balance
    contact(RECT, -5.4, -1.6, 1.8, 1.4, 0.15); // bloc
    contact(RECT, MOLD[0], MOLD[2], 1.5, 0.9, 0.15); // lingotière
    contact(RECT, 4.9, -1.6, 2.2, 1.7, -0.45); // laminoir
    contact(RECT, TRAY[0], TRAY[2], 3.2, 2.2, 0.06); // plateau
    contact(RECT, BOX[0], BOX[2], 1.8, 1.4, -0.3); // boîte de dépôt
    contact(RECT, BOOK[0], BOOK[2], 2.1, 2.6, -0.12); // registre
    contact(RECT, PHOTO[0], PHOTO[2], 1.9, 1.5, PHOTO_RY); // coin photo
    contact(RECT, TRIB[0], TRIB[2], 0.95, 0.95); // triboulet
    ([[-2.7, -3.9, 1.7], [8.2, -3.7, 1.4]] as const).forEach(([x, z, d]) => contact(ROUND, x, z, d, d)); // lampe, plante
  }

  // —— Moments : chaque station a son animation (docs/8 §5), rejouée à l'envers en remontant (« reverse »),
  // jouée jusqu'au bout puis remise à zéro hors champ (« oneshot »), ou jouée une seule fois, jamais rembobinée (« keep »).
  let shadowDirty = true;
  const v3 = new THREE.Vector3();
  /** Coin photo : repos → 2 prises (trois-quarts, gros plan) → repos. Temps en secondes. */
  const PHOTO_DUR = 4.1;
  const PHOTO_MOVES: [number, number][] = [[0, 1.05], [1.55, 2.15], [2.75, 4.0]];
  const PHOTO_SHOTS = [1.28, 2.35];
  const shotPose = (aRel: number, d: number, h: number) => {
    const a = PHOTO_RY + aRel;
    return { p: new THREE.Vector3(shoot.ringAt.x + Math.sin(a) * d, shoot.ringAt.y + h, shoot.ringAt.z + Math.cos(a) * d), ry: a, rx: Math.PI / 2 - Math.atan2(h, d) };
  };
  const restPose = { p: new THREE.Vector3(PHONE_REST.x, 0, PHONE_REST.z), ry: PHONE_REST.ry, rx: 0 };
  // prises à gauche de la bague (vue de la caméra) : on voit l'écran se remplir ET la bague
  const photoPoses = [restPose, shotPose(-0.6, 1.05, 0.55), shotPose(-0.8, 0.72, 0.32), restPose];
  const col = new THREE.Color();
  /** Moment qui tient le téléphone : son écran suit ce moment, pas la station la plus proche (sinon photo et scan s'échangent). */
  let phoneOwner: PhoneScreen | null = null;
  const holdPhone = (k: PhoneScreen, p: number) => { if (p > 0) phoneOwner = k; else if (phoneOwner === k) phoneOwner = null; };
  const photoFocus = new THREE.Sphere(shoot.ringAt.clone(), 1.3);
  const scanFocus = new THREE.Sphere(new THREE.Vector3(TRAY[0], 0.4, TRAY[2]), 1.9);

  /**
   * `ambient` : ambiance d'une station (la lampe), jamais conservée ailleurs : son faisceau voilerait les autres vues.
   * `hold` : jamais rejoué à l'envers ; en remontant, rien ne bouge, et le moment n'est remis à zéro qu'une fois
   * son objet (`focus`) sorti du champ, prêt à être rejoué à la descente.
   */
  const MOMENTS: Record<Moment, { dur: number; leave: 'reverse' | 'oneshot' | 'hold'; back?: number; ambient?: boolean; focus?: () => THREE.Sphere; apply: (p: number) => void }> = {
    lamp: {
      dur: 1.6, leave: 'reverse', back: 0.6, ambient: true,
      apply(p) {
        const on = seg(p, 0, 0.18);
        lamp.bulb.color.set(C.ink).lerp(col.set('#fff4d8'), on);
        lamp.beam.opacity = 0.32 * on;
        lamp.dustMat.opacity = 0.75 * seg(p, 0.2, 0.6);
        // la poussière dérive doucement pendant l'allumage, puis s'immobilise (aucune boucle à l'arrêt)
        for (const d of lamp.dust) d.s.position.set(d.base.x + 0.08 * Math.sin(d.ph + p * 2.4), d.base.y + 0.18 * p, d.base.z + 0.06 * Math.cos(d.ph + p * 2));
      },
    },
    weigh: {
      dur: 3.4, leave: 'reverse', back: 1.1,
      apply(p) {
        const t = p * 3.4;
        // le bocal s'incline vers la balance, verse, se redresse
        const tilt = -0.24 * (seg(t, 0, 0.4) - seg(t, 2.3, 2.8));
        weigh.jar.rotation.z = tilt;
        const ct = Math.cos(tilt), st = Math.sin(tilt);
        let w = 0, dip = 0, settling = 0;
        weigh.items.forEach((it, i) => {
          const t0 = 0.3 + i * 0.42, t1 = t0 + 0.8;
          const u = clamp01((t - t0) / (t1 - t0));
          const e = u * u * (3 - 2 * u);
          // départ : posé sur le tas, il penche avec le bocal (rotation autour du pied du bocal)
          const ox = it.from.x - JAR[0], oy = it.from.y;
          tmpA.set(JAR[0] + ox * ct - oy * st, ox * st + oy * ct, it.from.z);
          // trajectoire de Bézier : monte droit, sort par le goulot (bord à 1,2), redescend sur le plateau
          const c1x = tmpA.x + 0.1, c1y = 2.05, c2x = it.to.x - 0.25, c2y = it.to.y + 0.9;
          const a0 = (1 - e) ** 3, a1 = 3 * e * (1 - e) ** 2, a2 = 3 * e * e * (1 - e), a3 = e ** 3;
          v3.set(
            a0 * tmpA.x + a1 * c1x + a2 * c2x + a3 * it.to.x,
            a0 * tmpA.y + a1 * c1y + a2 * c2y + a3 * it.to.y,
            mix(tmpA.z, it.to.z, e),
          );
          // petit rebond à l'atterrissage
          const l = clamp01((t - t1) / 0.4);
          if (u >= 1 && l < 1) v3.y += 0.035 * Math.abs(Math.sin(l * Math.PI * 2)) * (1 - l);
          it.m.position.copy(v3);
          // tours entiers en vol : l'orientation d'arrivée est exactement celle de repos (à plat)
          const spin = (1 - e) * Math.PI * 2;
          it.m.rotation.set(it.rest.x + spin * it.turns[0], it.rest.y + spin * 0.5, it.rest.z + spin * it.turns[1]);
          const landed = u >= 1 ? 1 : 0;
          w += it.w * landed;
          // le plateau s'enfonce un instant à chaque arrivée
          if (landed && l < 1) { dip += 0.014 * Math.sin(l * Math.PI) * (1 - l * 0.5); settling = Math.max(settling, 1 - l); }
        });
        weigh.pan.position.y = weigh.panY - dip;
        // l'afficheur oscille brièvement avant de se stabiliser
        const shown = Math.max(0, w + (settling > 0 ? 0.37 * settling * Math.sin(t * 38) : 0));
        weigh.draw(shown, settling === 0);
      },
    },
    melt: {
      dur: 7.4, leave: 'oneshot',
      apply(p) {
        const t = p * 7.4;
        // 1. le chalumeau s'allume, chauffe, s'éteint avant qu'on soulève le creuset
        const fl = seg(t, 0, 0.35) * (1 - seg(t, 2.35, 2.7));
        melt.flame.visible = fl > 0.001;
        melt.flame.scale.setScalar(Math.max(0.001, fl));
        const heat = seg(t, 0.25, 2.1);
        heatColor(col, heat);
        melt.scrapMat.color.copy(col); melt.scrapMat.emissive.copy(col); melt.scrapMat.emissiveIntensity = heat * 0.8;
        // les chutes s'affaissent et fondent en une goutte qui grossit
        const fuse = seg(t, 0.9, 2.0);
        melt.scraps.forEach((m, i) => {
          const k = 1 - seg(fuse, i * 0.1, 0.55 + i * 0.1);
          m.visible = k > 0.01;
          m.scale.set(k, k, Math.max(0.01, k * k));
        });
        const pour = seg(t, 3.55, 4.6);
        const grow = seg(t, 1.0, 2.1);
        melt.bead.visible = grow > 0 && pour < 0.99;
        const bs = Math.max(0.001, grow * (1 - pour * 0.95));
        melt.bead.scale.set(bs, bs * (0.38 + 0.08 * Math.sin(t * 9) * (1 - pour)), bs);
        melt.beadMat.color.copy(col); melt.beadMat.emissive.copy(col); melt.beadMat.emissiveIntensity = 0.95 * heat;
        // 2. le creuset (pince) monte, glisse au-dessus de la lingotière, bascule autour de son bec, revient
        const go = seg(t, 2.55, 3.4), back = seg(t, 4.95, 5.75);
        const tilt = seg(t, 3.25, 3.75) * (1 - seg(t, 4.55, 5.0));
        const k = go * (1 - back);
        v3.lerpVectors(melt.restLip, melt.pourLip, k);
        v3.y += Math.sin(k * Math.PI) * 0.3 * (go < 1 ? 1 : 0) + Math.sin(back * Math.PI) * 0.3;
        const ang = 1.15 * tilt, ca = Math.cos(ang), sa = Math.sin(ang);
        // position = bec − rotation(bec) : le bec reste immobile pendant la bascule
        melt.crucible.position.set(v3.x - (LIP.x * ca + LIP.y * sa), v3.y - (-LIP.x * sa + LIP.y * ca), v3.z - LIP.z);
        melt.crucible.rotation.z = -ang;
        // 3. la coulée : un filet qui s'épaissit puis s'amincit, un éclat au point d'impact
        const flow = pour > 0 && pour < 1 ? Math.sin(Math.PI * pour) : 0;
        melt.stream.visible = flow > 0.02 && tilt > 0.5;
        if (melt.stream.visible) {
          melt.crucible.updateMatrixWorld(true);
          melt.crucible.localToWorld(tmpB.copy(LIP));
          const top = tmpB.clone(), bottom = tmpB.set(top.x, melt.moldTop.y + 0.01, top.z);
          stretch(melt.stream, bottom, top);
          const th = 0.012 + 0.028 * Math.sqrt(flow);
          melt.stream.scale.x = melt.stream.scale.z = th * (1 + 0.08 * Math.sin(t * 40));
        }
        melt.splashMat.opacity = 0.85 * flow;
        melt.splash.scale.setScalar(0.18 + 0.12 * flow + 0.03 * Math.sin(t * 30));
        // 4. le lingot se remplit depuis le point de coulée vers les deux bouts, puis refroidit
        melt.ingot.visible = pour > 0;
        const spread = seg(pour, 0, 0.7);
        const eject = seg(t, 6.05, 6.7);
        melt.ingot.scale.set(mix(0.2, 1, spread), Math.max(0.05, pour), mix(0.55, 1, spread));
        v3.set(mix(-0.22, 0, spread), 0.15 + 0.05 * pour, 0).lerp(INGOT_OUT, eject);
        v3.y += Math.sin(eject * Math.PI) * 0.35;
        melt.ingot.position.copy(v3);
        melt.ingot.rotation.set(eject * Math.PI, 0, 0);
        const cool = seg(t, 4.5, 6.2);
        coolColor(col, cool);
        melt.ingotMat.color.copy(col); melt.ingotMat.emissive.copy(col); melt.ingotMat.emissiveIntensity = 0.9 * (1 - cool);
        // lueur : sur le creuset pendant la chauffe, sur la lingotière après la coulée
        const glowCr = heat * (1 - pour), glowIn = pour * (1 - cool);
        if (glowCr >= glowIn) melt.light.position.copy(melt.crucible.position).add(tmpA.set(0, 0.55, 0));
        else melt.light.position.copy(melt.moldTop).add(tmpA.set(0.2, 0.45, 0));
        melt.light.intensity = 2.2 * Math.max(glowCr, glowIn);
        // étincelles (trajectoires calculées : lecture identique dans les deux sens)
        for (const sp of melt.sparks) {
          const dt = t - 3.65 - sp.t0;
          const on = dt > 0 && dt < 0.6;
          sp.s.visible = on;
          if (!on) continue;
          sp.s.position.set(melt.moldTop.x + sp.v.x * dt, melt.moldTop.y + 0.04 + sp.v.y * dt - 4.5 * dt * dt, melt.moldTop.z + sp.v.z * dt);
          sp.s.scale.setScalar(0.07 * (1 - dt / 0.6) + 0.015);
        }
        // 5. vapeur au refroidissement
        for (const st of melt.steam) {
          const l = (t - 4.7 - st.t0) / 1.4;
          const on = l > 0 && l < 1;
          st.s.visible = on;
          if (!on) continue;
          st.s.position.set(melt.moldTop.x + 0.22 + st.dx + 0.15 * l * st.dx, melt.moldTop.y + 0.08 + 0.75 * l, melt.moldTop.z + st.dz);
          st.s.scale.setScalar(0.14 + 0.4 * l);
          st.m.opacity = 0.42 * Math.sin(Math.PI * l) * (1 - cool * 0.5);
        }
        // 6. démoulé, le lingot reçoit son étiquette : poids pesé, perte au feu
        const tg = seg(t, 6.55, 7.2);
        melt.tag.visible = tg > 0;
        melt.tagMat.opacity = tg;
        melt.tag.position.copy(melt.tagPos).y += (1 - tg) * -0.12;
      },
    },
    roll: {
      dur: 3.3, leave: 'reverse', back: 1.0,
      apply(p) {
        const t = p * 3.3;
        // le lingot quitte l'établi, se présente entre les rouleaux, les traverse, puis la plaque se pose devant
        const lift = seg(t, 0, 0.6), turn = seg(t, 0.55, 2.4), drop = seg(t, 2.45, 3.15);
        roll.crank.rotation.x = -turn * Math.PI * 4;
        let y: number, z: number;
        if (turn <= 0) { z = mix(ROLL_IN.z, -ROLL_GAP.z, lift); y = mix(ROLL_IN.y, ROLL_GAP.y, lift) + Math.sin(lift * Math.PI) * 0.15; }
        else if (drop <= 0) { z = mix(-ROLL_GAP.z, ROLL_GAP.z, turn); y = ROLL_GAP.y; }
        else { z = mix(ROLL_GAP.z, ROLL_OUT.z, drop); y = mix(ROLL_GAP.y, ROLL_OUT.y, drop) + Math.sin(drop * Math.PI) * 0.12; }
        const flat = seg(z, -0.1, 0.25) * (turn > 0 ? 1 : 0);
        roll.ingot.position.set(0, y, z);
        roll.ingot.scale.set(1 + 0.25 * flat, 1 - 0.62 * flat, 1 + 1.1 * flat);
      },
    },
    ring: {
      dur: 3.6, leave: 'oneshot',
      apply(p) {
        const t = p * 3.6;
        // la bague quitte l'établi, passe au-dessus de la pointe et descend sur le triboulet
        const lift = seg(t, 0, 0.45), d = seg(t, 0.45, 0.85);
        ring.ring.position.lerpVectors(RING_REST, RING_TOP, lift).lerp(RING_SEATED, d);
        ring.ring.position.y += Math.sin(lift * Math.PI) * 0.4 * (1 - d);
        // le maillet se lève, deux coups, se repose
        const hold = seg(t, 0.3, 0.9) * (1 - seg(t, 2.6, 3.3));
        ring.mallet.position.lerpVectors(MALLET_REST.pos, MALLET_HOLD.pos, hold);
        ring.mallet.rotation.y = mix(MALLET_REST.ry, MALLET_HOLD.ry, hold);
        const hit = (c: number) => Math.max(0, 1 - Math.abs(t - c) / 0.16);
        ring.mallet.rotation.z = 0.3 * (hit(1.15) + hit(1.65)) * hold - 0.25 * hold * (1 - hit(1.15) - hit(1.65));
        const k = 1 + 0.06 * (hit(1.2) + hit(1.7));
        ring.ring.scale.set(k, k, 1);
        // la scie coupe ; les copeaux tombent sur la peau
        const saw = seg(t, 1.9, 2.0) * (1 - seg(t, 3.2, 3.3));
        ring.saw.position.y = 0.13 + saw * 0.11 * Math.sin((t - 1.9) * 16);
        for (const s of ring.scraps) {
          const u = clamp01((t - s.t0) / 0.5);
          s.m.visible = u > 0;
          s.m.position.lerpVectors(s.from, s.to, u);
          s.m.position.y = mix(s.from.y, s.to.y, u * u);
          s.m.rotation.set(u * s.r * 3, s.r, u * 4);
        }
      },
    },
    photo: {
      // un aller, jamais de retour : une fois prises, les photos restent sur la fiche (remises à zéro hors champ)
      dur: PHOTO_DUR, leave: 'hold', focus: () => photoFocus,
      apply(p) {
        const t = p * PHOTO_DUR;
        let i = 0;
        while (i < PHOTO_MOVES.length - 1 && t >= PHOTO_MOVES[i + 1]![0]) i++;
        const [a, b] = PHOTO_MOVES[i]!, u = seg(t, a, b);
        const A = photoPoses[i]!, B = photoPoses[i + 1]!;
        // déclencheur : petit recul du téléphone, éclair, la photo arrive sur l'écran
        let f = 0;
        for (const s of PHOTO_SHOTS) f = Math.max(f, seg(t, s, s + 0.05) * (1 - seg(t, s + 0.07, s + 0.4)));
        setPhotoCount(PHOTO_SHOTS.filter((s) => t >= s + 0.05).length);
        shoot.paper.emissive.setScalar(0.32 * f);
        shoot.ring.emissive.setScalar(0.55 * f);
        if (prog.scan > 0) return; // le scan tient le téléphone
        holdPhone('photos', p);
        const g = phone.group;
        g.position.lerpVectors(A.p, B.p, u);
        g.position.y += Math.sin(u * Math.PI) * (i === 0 || i === PHOTO_MOVES.length - 1 ? 0.5 : 0.12);
        g.rotation.y = mix(A.ry, B.ry, u);
        g.rotation.x = mix(A.rx, B.rx, u) + 0.05 * f;
        // ombre : s'efface quand le téléphone est levé
        const up = clamp01(g.position.y / 0.6);
        phoneShadow.position.set(g.position.x, 0.002, g.position.z);
        phoneShadow.rotation.y = g.rotation.y;
        (phoneShadow.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - 0.75 * up);
        shoot.flashS.visible = f > 0.001;
        if (f > 0.001) {
          g.updateMatrixWorld(true);
          g.localToWorld(shoot.flashS.position.set(-0.2, -0.1, -0.58));
          shoot.flash.opacity = f;
          shoot.flashS.scale.setScalar(0.5 + 0.6 * f);
        }
      },
    },
    scan: {
      dur: 3.9, leave: 'hold', focus: () => scanFocus,
      apply(p) {
        const t = p * 3.9;
        holdPhone('inventory', p);
        const lift = seg(t, 0, 0.7);
        const sweep = seg(t, 0.75, 2.4);
        // une fois le plateau scanné, le téléphone revient se poser : l'état final reste lisible (coches)
        const ret = seg(t, 2.75, 3.75);
        const bx = mix(-1.25, 1.25, sweep);
        // téléphone : du repos au-dessus du plateau, puis suit le rayon
        scan.tray.updateMatrixWorld(true);
        const hover = scan.tray.localToWorld(v3.set(bx - 0.05, 1.45, -0.1));
        const up = lift * (1 - ret);
        phone.group.position.set(mix(PHONE_REST.x, hover.x, up), Math.sin(lift * Math.PI) * 0.6 * (1 - ret) + Math.sin(ret * Math.PI) * 0.5 + hover.y * up, mix(PHONE_REST.z, hover.z, up));
        phone.group.rotation.y = mix(PHONE_REST.ry, 0.06, up);
        phone.group.rotation.x = -0.12 * up;
        phoneShadow.position.set(phone.group.position.x, 0.002, phone.group.position.z);
        phoneShadow.rotation.y = phone.group.rotation.y;
        (phoneShadow.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - 0.7 * up);
        const on = seg(t, 0.7, 0.85) * (1 - seg(t, 2.45, 2.75));
        scan.beamMat.opacity = 0.85 * on;
        scan.fanMat.opacity = 0.1 * on;
        scan.beam.position.x = bx;
        scan.fan.position.set(bx, 0.09, 0);
        scan.fan.scale.set(1, 1.3, 1);
        scan.checks.forEach((c) => {
          const u = clamp01((bx - c.x) / 0.18) * (sweep > 0 ? 1 : 0);
          const k = 1.9, w = u - 1;
          c.m.scale.setScalar(Math.max(0.001, u <= 0 ? 0 : 1 + (k + 1) * w * w * w + k * w * w));
        });
      },
    },
    box: {
      dur: 3.4, leave: 'reverse', back: 0.9,
      apply(p) {
        const t = p * 3.4;
        depot.items.forEach((it, i) => {
          const u = seg(t, i * 0.22, 0.7 + i * 0.22);
          it.m.position.lerpVectors(it.from, it.to, u);
          it.m.position.y += Math.sin(u * Math.PI) * 0.55;
        });
        depot.lid.rotation.x = LID_OPEN * (1 - seg(t, 1.15, 1.85));
        // le bon arrive de la gauche, hors champ, plane au-dessus de l'établi et se pose sur le couvercle
        const s = seg(t, 1.75, 3.3);
        const f = depot.slipFrom;
        depot.slip.visible = s > 0;
        depot.slip.position.set(mix(f.x, 0.02, s), mix(f.y, 0.575, s) + Math.sin(s * Math.PI) * 0.35, mix(f.z, 0.1, s));
        depot.slip.rotation.set(-Math.PI / 2 + (1 - s) * 0.45 + Math.sin(s * Math.PI * 2) * 0.08 * (1 - s), 0, mix(0.9, 0.12, s));
      },
    },
    registry: {
      dur: 3.4, leave: 'reverse', back: 1.0,
      apply(p) {
        const t = p * 3.4;
        // la couverture bascule et vient s'appuyer sur l'établi, à gauche
        book.cover.rotation.z = (Math.PI + 0.13) * seg(t, 0, 0.9);
        const w = seg(t, 1.0, 1.9);
        book.line.visible = w > 0;
        book.line.scale.x = Math.max(0.001, w);
        // le poinçon se lève, va au-dessus de la page, frappe
        // …puis remonte et retourne à sa place : la marque reste sur la page
        const up = seg(t, 1.8, 2.3) * (1 - seg(t, 2.85, 3.35)), strike = seg(t, 2.35, 2.48) * (1 - seg(t, 2.6, 2.85));
        book.punch.position.lerpVectors(PUNCH_REST, PUNCH_UP, up);
        book.punch.position.y = mix(book.punch.position.y, PUNCH_HIT.y, strike);
        book.mark.opacity = seg(t, 2.46, 2.6);
      },
    },
  };
  const KEYS = Object.keys(MOMENTS) as Moment[];
  const prog = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Moment, number>;
  /** Station de chaque moment, dans l'ordre du parcours. */
  const MOMENT_STATION = Object.fromEntries(KEYS.map((k) => [k, STATION_MOMENT.indexOf(k)])) as Record<Moment, number>;
  /** Moment imposé par la page (station posée) ; undefined = celui de la station active. */
  let forced: Moment | null | undefined;
  let moment: Moment | null = null;

  // Textures d'écrans dessinées pendant les temps morts du navigateur, pas au moment du scroll
  let prebuilt = false;
  function prebuild() {
    if (prebuilt) return;
    prebuilt = true;
    const idle = (cb: () => void) => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 400));
    (Object.keys(PHONE_SCREENS) as PhoneScreen[]).forEach((k) => idle(() => getPhoneTex(k)));
    if (!touch) (Object.keys(LAPTOP_SCREENS) as LaptopScreen[]).forEach((k) => idle(() => getLaptopTex(k)));
  }

  /** Station regardée : posée (mode station) ou la plus proche sur le parcours (scroll). */
  let active = 0;
  function setScreens(s: number) {
    const lk = LAPTOP_AT[s] ?? 'journee', pk = phoneOwner ?? PHONE_AT[s] ?? 'purchase';
    if (lk !== laptop.kind && laptop.screen) { laptop.kind = lk; laptop.screen.map = getLaptopTex(lk); dirty = true; }
    if (pk !== phone.kind && phone.screen) { phone.kind = pk; phone.screen.map = getPhoneTex(pk); dirty = true; }
  }

  /** La caméra regarde-t-elle déjà l'objet ? (les animations attendent son arrivée pour être vues) */
  const tgtV = new THREE.Vector3();
  function arrived() {
    tgtV.set(...STATIONS[active]!.target);
    return cTgt.distanceTo(tgtV) < 0.35;
  }
  /**
   * Règle : une animation ne revient jamais en arrière tant qu'on avance.
   * - station regardée : elle se joue (après l'arrivée de la caméra) et reste dans son état final ;
   * - commencée : elle va toujours au bout ;
   * - parcours (scroll) : une station dépassée reste jouée (jouée vite si on l'a survolée), et seul un retour
   *   AVANT sa station la rembobine (à l'envers si elle s'y prête, sinon remise à zéro une fois hors champ) ;
   * - « hold » (coin photo, scan : le téléphone) : en remontant, rien ne bouge ; remise à zéro d'un coup une fois
   *   son objet hors champ (ou la station loin derrière), pour être rejouée à la descente.
   */
  const frustum = new THREE.Frustum(), projM = new THREE.Matrix4();
  function stepMoments(dt: number) {
    let moving = false;
    const here = arrived();
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const k of KEYS) {
      const def = MOMENTS[k], p = prog[k];
      let to = p > 0 ? 1 : 0, rate = 1;
      if (moment === k) {
        to = 1;
        if (p === 0 && !here && !reduced) continue; // attend que la caméra soit posée
        if (p === 0 && k === 'photo' && prog.scan > 0) continue; // le scan garde le téléphone : pas de photos à vide
      } else if (def.ambient) {
        to = 0;
      } else if (def.leave === 'hold') {
        to = p > 0 ? 1 : 0;
        if (station < 0) {
          const idx = RANK[MOMENT_STATION[k]]!, at = RANK[active]!;
          if (at < idx && p > 0) { if (idx - at >= 3 || !frustum.intersectsSphere(def.focus!())) to = 0; }
          // le scan survolé se joue vite ; les photos attendent qu'on les regarde
          else if (at > idx && k === 'scan' && p === 0) { to = 1; rate = 3; }
        }
      } else if (station < 0) {
        const idx = RANK[MOMENT_STATION[k]]!, here = RANK[active]!;
        if (here > idx) { to = 1; if (p === 0) rate = 3; }
        else if (here < idx && (def.leave === 'reverse' || idx - here >= 2)) to = 0;
      }
      if (p === to) continue;
      let next: number;
      if (reduced) next = to;
      else if (to > p) next = Math.min(1, p + (dt * rate) / def.dur);
      else next = def.leave === 'reverse' ? Math.max(0, p - dt / (def.back ?? def.dur / 1.3)) : 0; // hold, oneshot : d'un coup
      prog[k] = next;
      def.apply(next);
      moving = true;
    }
    return moving;
  }
  // état initial de chaque moment (repos)
  KEYS.forEach((k) => MOMENTS[k].apply(0));

  /** Flamme vivante : seule animation en boucle, uniquement quand on est à la station 2. */
  function flicker(time: number) {
    melt.flames.forEach((s, i) => {
      const base = s.userData.s as number;
      s.scale.setScalar(base * (0.88 + 0.12 * Math.sin(time * (17 + i * 5) + i) + 0.06 * Math.sin(time * 31 + i * 2)));
    });
  }

  // —— Ombres : cadrage de la caméra d'ombre au plus près des objets (même carte, ~2× plus de détail)
  {
    scene.updateMatrixWorld(true);
    const cam = sun.shadow.camera;
    cam.position.copy(sun.position);
    cam.lookAt(sun.target.position);
    cam.updateMatrixWorld(true);
    const inv = cam.matrixWorldInverse, bb = new THREE.Box3(), v = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      bb.copy(o.geometry.boundingBox!);
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    });
    // marge : objets soulevés (bague, creuset, téléphone, couvercle, poinçon)
    const m = 1.4;
    if (Number.isFinite(x0)) Object.assign(cam, { left: x0 - m, right: x1 + m, bottom: y0 - m, top: y1 + m });
    cam.updateProjectionMatrix();
  }

  // —— Animation
  let W = 1, H = 1;
  let target = 0, cur = 0;
  let px = 0, py = 0, cpx = 0, cpy = 0;
  let clip = { t: 0, r: 0, b: 0, l: 0 };
  let raf = 0;
  // rendu à la demande : on ne redessine que si la caméra, le cadre ou un objet a bougé
  let dirty = true;
  const last = new Float64Array(10).fill(NaN);
  const vPos = new THREE.Vector3(), vTgt = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

  /**
   * progression 0..1 → pose caméra. Une station par « knot » (calés sur les textes de journey.tsx).
   * Entre deux knots, la caméra accélère et décélère en sinus : vitesse nulle sur chaque station.
   */
  const knots = [0, 0.16, 0.25, 0.34, 0.43, 0.53, 0.63, 0.72, 0.81, 0.95];
  const order = PATH;
  const HOLD = 0.008;
  const sine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
  function pose(p: number) {
    let i = 0;
    while (i < knots.length - 2 && p > knots[i + 1]!) i++;
    const k0 = knots[i]!, k1 = knots[i + 1]!;
    const t = sine(Math.min(1, Math.max(0, (p - k0 - HOLD) / (k1 - k0 - 2 * HOLD))));
    const s0 = STATIONS[order[i]!]!, s1 = STATIONS[order[i + 1]!]!;
    a.set(...s0.pos); b.set(...s1.pos); vPos.lerpVectors(a, b, t);
    a.set(...s0.target); b.set(...s1.target); vTgt.lerpVectors(a, b, t);
    vPos.y += Math.sin(t * Math.PI) * 0.6;
  }
  /** Knot le plus proche de p : [station, écart]. */
  function nearest(p: number): [number, number] {
    let best = 0;
    for (let i = 1; i < knots.length; i++) if (Math.abs(p - knots[i]!) < Math.abs(p - knots[best]!)) best = i;
    return [order[best]!, Math.abs(p - knots[best]!)];
  }

  // Mode « station » : la caméra se pose sur une station et orbite doucement.
  let station = -1;
  const cPos = new THREE.Vector3(...STATIONS[0]!.pos), cTgt = new THREE.Vector3(...STATIONS[0]!.target);
  const sPos = cPos.clone(), sTgt = cTgt.clone();
  const clock = new THREE.Clock(false);
  let elapsed = 0;

  // Qualité adaptative : si la machine peine (< ~48 i/s en moyenne), on baisse la densité de pixels.
  let dpr = soft ? 1 : Math.min(window.devicePixelRatio, touch ? 1.25 : 1.75);
  renderer.setPixelRatio(dpr);
  let warm = 0, sampleT = 0, sampleN = 0;
  function adapt(dt: number) {
    if (warm < 40) { warm++; return; }
    sampleT += dt; sampleN++;
    if (sampleN < 60) return;
    if (sampleT / sampleN > 1 / 48 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.375);
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      warm = 0;
    }
    sampleT = sampleN = 0;
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.1);
    elapsed += dt;
    const k = (f: number) => (reduced ? 1 : 1 - Math.pow(1 - f, dt * 60));
    if (!reduced) { cpx += (px - cpx) * k(0.05); cpy += (py - cpy) * k(0.05); }
    let auto: Moment | null;
    if (station >= 0) {
      const st = STATIONS[station]!;
      a.set(...st.target);
      b.set(...st.pos).sub(a).applyAxisAngle(UP, soft || reduced ? 0 : Math.sin(elapsed * 0.25) * 0.12).add(a);
      sPos.lerp(b, k(0.03));
      sTgt.lerp(a, k(0.03));
      cPos.lerp(sPos, k(0.035));
      cTgt.lerp(sTgt, k(0.035));
      vPos.copy(cPos); vTgt.copy(cTgt);
      active = station;
      auto = STATION_MOMENT[station] ?? null;
    } else {
      cur += (target - cur) * k(0.045);
      pose(cur);
      cPos.lerp(vPos, k(0.06));
      cTgt.lerp(vTgt, k(0.06));
      vPos.copy(cPos); vTgt.copy(cTgt);
      sPos.copy(cPos); sTgt.copy(cTgt);
      const [s, gap] = nearest(cur);
      active = s;
      auto = gap < 0.03 ? STATION_MOMENT[s] ?? null : null;
    }
    moment = forced === undefined ? auto : forced;
    setScreens(active);
    // ombres : la carte n'est recalculée que si un objet bouge
    if (stepMoments(dt) || shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; dirty = true; }
    // coin photo : l'étiquette du lingot (fonte) flotterait devant le fond photo
    const tagOn = melt.tagMat.opacity > 0 && active !== 11;
    if (melt.tag.visible !== tagOn) { melt.tag.visible = tagOn; dirty = true; }
    if (melt.flame.visible && active === 2 && !reduced && !soft) { flicker(elapsed); dirty = true; }
    camera.position.copy(vPos);
    camera.position.x += cpx * 0.35;
    camera.position.y += cpy * 0.2;
    camera.lookAt(vTgt);
    const cx = (clip.l + (W - clip.r)) / 2, cy = (clip.t + (H - clip.b)) / 2;
    const now = [camera.position.x, camera.position.y, camera.position.z, vTgt.x, vTgt.y, vTgt.z, cx, cy, W, H];
    for (let i = 0; i < now.length; i++) if (Math.abs(now[i]! - last[i]!) > 1e-4 || Number.isNaN(last[i]!)) { dirty = true; last[i] = now[i]!; }
    if (!dirty) return; // scène immobile : rien à redessiner
    dirty = false;
    adapt(raw);
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    renderer.render(scene, camera);
  }

  prebuild();

  return {
    setProgress(p: number) { target = p; if (reduced) cur = p; },
    /** Passe en mode station (≥ 0) ; -1 revient au pilotage par le scroll. */
    setStation(i: number, immediate = false) {
      station = Math.min(i, STATIONS.length - 1);
      if ((immediate || reduced) && station >= 0) { cPos.set(...STATIONS[station]!.pos); cTgt.set(...STATIONS[station]!.target); sPos.copy(cPos); sTgt.copy(cTgt); }
    },
    /** Moment imposé (page Fonctionnalités) ; null = aucun ; undefined = celui de la station. */
    setMoment(m: string | null | undefined) { dirty = true; forced = m === undefined ? undefined : m && m in MOMENTS ? (m as Moment) : null; },
    jump(p: number) { target = cur = p; pose(p); cPos.copy(vPos); cTgt.copy(vTgt); },
    setPointer(x: number, y: number) { px = x; py = y; },
    setClip(c: typeof clip) { clip = c; },
    resize(w: number, h: number) {
      W = w; H = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < 700 ? 42 : 30;
      camera.updateProjectionMatrix();
      dirty = true;
    },
    start() { if (!raf) { clock.start(); warm = 0; sampleT = sampleN = 0; frame(); } },
    stop() { cancelAnimationFrame(raf); raf = 0; clock.stop(); },
    dispose() {
      cancelAnimationFrame(raf);
      scene.traverse((o) => { if (o instanceof THREE.LineSegments) o.geometry.dispose(); });
      laptopTex.forEach((t) => t.dispose());
      phoneTex.forEach((t) => t.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
export type DeskScene = ReturnType<typeof createDeskScene>;
