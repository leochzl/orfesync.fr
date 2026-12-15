import * as THREE from 'three';
import { APP, APP_ROW, CARD, PHONE, SITE, SLOT, drawAppScreen, drawFlyingCard, drawPhoneScreen, drawSiteScreen, type Stage } from './site-screens';
import type { Fonts } from './screens';

/**
 * Scène « Site connecté » (docs/16_SITE_CONNECTE.md §5), même rendu bicolore que l'atelier (docs/8 §3) :
 * toon blanc, ambiante grenat, soleil blanc rasant, contours encre. L'or sert aux étincelles de données.
 * Trois écrans flottants : l'app OrfèSync, le site de l'atelier, le téléphone d'une cliente, reliés par deux câbles
 * (gaine grenat, fiches aux deux bouts, flux de données doré qui court dans le câble).
 * Tout est piloté par la progression du scroll (0 → 1) ; seules les étincelles et la dérive du décor vivent au temps.
 */

const C = { grenat: '#8a2a35', deep: '#5a1820', ink: '#2a1418', paper: '#ffffff', bench: '#f6f1ea', cream: '#efe6da', silver: '#c9ced6', gold: '#d9a441' };
type V3 = [number, number, number];

/** Repères du scroll (gardés en phase avec les légendes de site-hero.tsx). */
export const SITE_BEATS = { flyFrom: 0.18, flyTo: 0.48, saleFrom: 0.56, saleTo: 0.84 };

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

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

function fonts(): Fonts {
  const css = getComputedStyle(document.documentElement);
  const pick = (v: string, fb: string) => (css.getPropertyValue(v).trim() || fb);
  return { sans: pick('--font-geist-sans', 'system-ui'), mono: pick('--font-geist-mono', 'monospace') };
}

export function createSiteScene(canvas: HTMLCanvasElement) {
  const F = fonts();
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const soft = isSoftwareGL();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !soft, alpha: false, powerPreference: touch ? 'default' : 'high-performance' });
  renderer.shadowMap.enabled = true;
  // ombres floutées (VSM) reçues par le seul sol : douces, légères, sans escalier de pixels
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(C.bench);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bench);
  scene.fog = new THREE.Fog(C.bench, 26, 52);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  scene.add(new THREE.AmbientLight(C.grenat, 1.6));
  scene.add(new THREE.HemisphereLight('#ffffff', C.cream, 0.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(-8, 12, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -5, near: 4, far: 30 });
  sun.shadow.radius = touch ? 6 : 10;
  sun.shadow.blurSamples = touch ? 8 : 16;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const grad = new THREE.DataTexture(new Uint8Array([70, 255]), 2, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const toon = (color: string, extra: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const M = { paper: toon(C.paper), bench: toon(C.bench), cream: toon(C.cream), grenat: toon(C.grenat), deep: toon(C.deep), silver: toon(C.silver) };
  const lineMat = new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.5 });
  const disposables: { dispose(): void }[] = [renderer, grad, lineMat, ...Object.values(M)];
  const keep = <T extends { dispose(): void }>(d: T) => { disposables.push(d); return d; };

  function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, pos: V3 = [0, 0, 0], outline = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.castShadow = true;
    if (outline) m.add(new THREE.LineSegments(keep(new THREE.EdgesGeometry(geo, 30)), lineMat));
    parent.add(m);
    keep(geo);
    return m;
  }
  const rrShape = (w: number, h: number, r: number) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  const slab = (w: number, h: number, t: number, r: number) => new THREE.ExtrudeGeometry(rrShape(w, h, r), { depth: t, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -t / 2);
  const roundPlane = (w: number, h: number, r: number) => {
    const geo = new THREE.ShapeGeometry(rrShape(w, h, r), 8);
    const pos = geo.attributes.position!, uv = geo.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / w + 0.5, pos.getY(k) / h + 0.5);
    return geo;
  };

  /** Écran dessiné : canvas 2D redessiné quand l'état change. */
  function screenTex(w: number, h: number, scale: number) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d')!;
    g.scale(scale, scale);
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { g, t };
  }
  const q = touch ? 1 : 1.4;
  const siteScr = screenTex(SITE.w, SITE.h, q);
  const appScr = screenTex(APP.w, APP.h, q);
  const phoneScr = screenTex(PHONE.w, PHONE.h, touch ? 1.5 : 2);
  const cardScr = screenTex(CARD.w, CARD.h, 2);
  drawFlyingCard(cardScr.g, F);

  // —— Sol : papier uni, et par-dessus un voile d'ombre grenat translucide (seul à recevoir les ombres)
  const floorGeo = keep(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2));
  scene.add(new THREE.Mesh(floorGeo, keep(new THREE.MeshBasicMaterial({ color: C.bench }))));
  const shade = new THREE.Mesh(floorGeo, keep(new THREE.ShadowMaterial({ color: C.deep, opacity: 0.16 })));
  shade.position.y = 0.002;
  shade.receiveShadow = true;
  scene.add(shade);

  /** Un écran flottant : dalle blanche + face texturée (z = +t/2). */
  function device(w: number, h: number, t: number, r: number, tex: THREE.Texture, bezel = 0.06, mat: THREE.Material = M.paper) {
    const g = new THREE.Group();
    mesh(slab(w, h, t, r), mat, g);
    const face = new THREE.Mesh(keep(roundPlane(w - 2 * bezel, h - 2 * bezel, Math.max(0.02, r - bezel))), keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
    face.position.z = t / 2 + 0.003;
    g.add(face);
    scene.add(g);
    return { g, w, h, t, bezel };
  }
  const SW = 6.4, SH = SW * SITE.h / SITE.w;
  const site = device(SW + 0.12, SH + 0.12, 0.14, 0.14, siteScr.t);
  const AW = 3.6, AH = AW * APP.h / APP.w;
  const app = device(AW + 0.12, AH + 0.12, 0.12, 0.12, appScr.t);
  const PW = 1.25, PH = PW * PHONE.h / PHONE.w;
  const phone = device(PW + 0.12, PH + 0.12, 0.13, 0.2, phoneScr.t, 0.06, M.deep);

  /** Point d'un écran en pixels de son canvas → coordonnées locales de la face. */
  const px = (d: typeof site, cw: number, ch: number, x: number, y: number, z = 0) =>
    new THREE.Vector3((x / cw - 0.5) * (d.w - 2 * d.bezel), (0.5 - y / ch) * (d.h - 2 * d.bezel), d.t / 2 + z);

  // —— Carte produit volante
  const CW = (SLOT.w / SITE.w) * SW, CH = (SLOT.h / SITE.h) * SH;
  const card = new THREE.Group();
  mesh(slab(CW, CH, 0.04, 0.07), M.paper, card, [0, 0, -0.025]);
  const cardFace = new THREE.Mesh(keep(roundPlane(CW, CH, 0.07)), keep(new THREE.MeshBasicMaterial({ map: cardScr.t, toneMapped: false, transparent: true })));
  cardFace.position.z = 0.0;
  card.add(cardFace);
  card.visible = false;
  scene.add(card);

  // —— Décor : anneaux et pierres qui flottent
  const decor: { m: THREE.Object3D; base: THREE.Vector3; sp: number; ph: number }[] = [];
  const ringGeo = keep(new THREE.TorusGeometry(0.34, 0.075, 12, 40));
  const gemGeo = keep(new THREE.OctahedronGeometry(0.26, 0));
  function float(geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3, outline: boolean, rot: V3) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.rotation.set(...rot);
    m.castShadow = true;
    if (outline) m.add(new THREE.LineSegments(keep(new THREE.EdgesGeometry(geo, 30)), lineMat));
    scene.add(m);
    decor.push({ m, base: new THREE.Vector3(...pos), sp: 0.4 + Math.random() * 0.3, ph: Math.random() * 6 });
    return m;
  }
  float(ringGeo, M.silver, [-2.4, 5.3, -1.2], false, [1.1, 0.3, 0]);
  float(ringGeo, M.silver, [6.4, 4.4, -0.6], false, [0.4, 1.2, 0.2]);
  float(ringGeo, M.silver, [-7.0, 4.8, 0.2], false, [1.4, 0, 0.5]); // au-dessus de l'app, loin du titre
  float(gemGeo, M.grenat, [3.0, 5.6, -1.6], true, [0.3, 0.5, 0]);
  float(gemGeo, M.grenat, [6.6, 0.75, 2.8], true, [0.1, 0.2, 0.4]); // à droite, sous le téléphone : jamais derrière le texte

  // —— Fils et étincelles
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const sparkMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: C.gold, transparent: true, depthWrite: false }));
  const coreMat = keep(new THREE.MeshBasicMaterial({ color: '#fff4dc' }));
  const coreGeo = keep(new THREE.SphereGeometry(0.045, 10, 8));
  const orderMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: C.grenat, transparent: true, depthWrite: false, opacity: 0.85 }));

  /** Câble : courbe de Bézier qui sort perpendiculaire à chaque écran, gaine, flux doré qui y court, deux fiches. */
  type Wire = { curve: THREE.Curve<THREE.Vector3>; parts: THREE.Object3D[]; flow: THREE.Texture | null };
  const wires: Wire[] = [0, 1].map(() => ({ curve: new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), parts: [], flow: null }));
  const sheathMat = keep(toon(C.grenat));
  const plugMat = keep(toon(C.deep));
  /** Flux : traits dorés flous sur fond transparent, répétés le long du câble et déroulés au temps. */
  const flowTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 4;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, 'rgba(255,236,190,0)'); gr.addColorStop(0.62, 'rgba(255,236,190,0)'); gr.addColorStop(0.86, 'rgba(255,236,190,.95)'); gr.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 4);
    const t = keep(new THREE.CanvasTexture(c)); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // fiche : boîtier arrondi, embout métal (dans l'écran), manchon souple côté câble ; axe +y = vers le câble
  const plugBody = keep(new THREE.CylinderGeometry(0.075, 0.085, 0.24, 18));
  const plugTip = keep(new THREE.BoxGeometry(0.1, 0.09, 0.04));
  const plugBoot = keep(new THREE.CylinderGeometry(0.04, 0.07, 0.12, 14));
  const plugEdges = keep(new THREE.EdgesGeometry(plugBody, 40));
  const PLUG = 0.32;
  function plug(at: THREE.Vector3, out: THREE.Vector3) {
    const g = new THREE.Group();
    g.position.copy(at);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    g.add(new THREE.Mesh(plugTip, M.silver));
    const body = new THREE.Mesh(plugBody, plugMat); body.position.y = 0.14; body.castShadow = true; g.add(body);
    body.add(new THREE.LineSegments(plugEdges, lineMat));
    const boot = new THREE.Mesh(plugBoot, sheathMat); boot.position.y = 0.31; boot.castShadow = true; g.add(boot);
    scene.add(g);
    return g;
  }
  /** Retire un câble de la scène ; seuls la gaine et le flux lui sont propres (les fiches partagent leurs géométries). */
  function disposeWire(w: Wire) {
    w.parts.forEach((o) => {
      scene.remove(o);
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.material !== sheathMat) (o.material as THREE.Material).dispose(); }
    });
    w.flow?.dispose();
    w.parts = []; w.flow = null;
  }
  function buildWire(w: Wire, a: THREE.Vector3, aOut: THREE.Vector3, b: THREE.Vector3, bOut: THREE.Vector3, sag: number) {
    disposeWire(w);
    const a1 = a.clone().addScaledVector(aOut, PLUG), b1 = b.clone().addScaledVector(bOut, PLUG);
    // le câble pend, mais ne traverse jamais le sol : on raccourcit les poignées tant qu'il descend trop bas
    let reach = a1.distanceTo(b1) * 0.42;
    const c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      c1.copy(a1).addScaledVector(aOut, reach); c1.y -= sag;
      c2.copy(b1).addScaledVector(bOut, reach); c2.y -= sag;
      w.curve = new THREE.CubicBezierCurve3(a1, c1, c2, b1);
      if (Math.min(...w.curve.getPoints(24).map((v) => v.y)) > 0.18) break;
      reach *= 0.85; sag *= 0.8;
    }
    const sheath = new THREE.Mesh(new THREE.TubeGeometry(w.curve, 140, 0.042, 12), sheathMat);
    sheath.castShadow = true;
    // flux : gaine extérieure translucide, additive, dont la texture défile de l'app vers le client
    const len = w.curve.getLength();
    const flow = flowTex.clone(); flow.repeat.set(Math.max(1, Math.round(len / 1.1)), 1); flow.needsUpdate = true;
    const glow = new THREE.Mesh(new THREE.TubeGeometry(w.curve, 140, 0.05, 12), new THREE.MeshBasicMaterial({ map: flow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd98a' }));
    glow.renderOrder = 2;
    w.flow = flow;
    w.parts = [sheath, glow, plug(a, aOut), plug(b, bOut)];
    scene.add(sheath, glow);
  }

  /** Étincelles au repos : circulent en continu sur les deux fils, dans les deux sens. */
  const sparks: { s: THREE.Sprite; core: THREE.Mesh; wire: number; off: number; dir: 1 | -1; sp: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(sparkMat); s.scale.setScalar(0.32);
    const core = new THREE.Mesh(coreGeo, coreMat);
    scene.add(s, core);
    sparks.push({ s, core, wire: i % 2, off: i / 6, dir: i < 3 ? 1 : -1, sp: 0.16 + (i % 3) * 0.03 });
  }
  /** La commande : grosse étincelle grenat + cœur doré, du téléphone vers le site puis vers l'app. */
  const order = new THREE.Sprite(orderMat); order.scale.setScalar(0.7);
  const orderCore = new THREE.Sprite(sparkMat); orderCore.scale.setScalar(0.38);
  order.visible = orderCore.visible = false;
  scene.add(order, orderCore);

  /** Éclats quand une fiche se pose ou qu'une vente arrive. */
  const bursts: { s: THREE.Sprite; v: THREE.Vector3; life: number; at: THREE.Vector3 }[] = [];
  const burstMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: C.gold, transparent: true, depthWrite: false }));
  function burst(at: THREE.Vector3, n = 12) {
    if (reduced || soft) return;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(burstMat.clone()); s.scale.setScalar(0.18);
      s.position.copy(at);
      const a = (i / n) * Math.PI * 2;
      scene.add(s);
      bursts.push({ s, v: new THREE.Vector3(Math.cos(a), Math.sin(a), 0.4).multiplyScalar(1.6 + Math.random()), life: 0, at: at.clone() });
    }
  }

  // —— Mise en place (dépend du format : paysage ou portrait)
  let portrait = false;
  const keys: { pos: THREE.Vector3; tgt: THREE.Vector3 }[] = [];
  let camPath: THREE.CatmullRomCurve3, tgtPath: THREE.CatmullRomCurve3;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  function layout() {
    if (portrait) {
      site.g.position.set(0, 3.4, 0); site.g.rotation.set(0, 0, 0);
      app.g.position.set(-1.0, 6.9, 0.9); app.g.rotation.set(0.05, 0.18, 0.02); app.g.scale.setScalar(0.92);
      phone.g.position.set(2.0, 1.15, 1.7); phone.g.rotation.set(0, -0.28, 0); phone.g.scale.setScalar(0.95);
    } else {
      site.g.position.set(0, 3.0, 0); site.g.rotation.set(0, 0, 0);
      app.g.position.set(-5.1, 2.5, 1.7); app.g.rotation.set(0, 0.42, 0); app.g.scale.setScalar(1);
      phone.g.position.set(4.85, 2.05, 1.9); phone.g.rotation.set(0, -0.42, 0); phone.g.scale.setScalar(1);
    }
    scene.updateMatrixWorld(true);
    const hw = (site.w / 2), hh = site.h / 2;
    /** Point d'attache sur le chant d'un écran (repère local) et direction sortante (monde). */
    const at = (d: typeof site, x: number, y: number, ox: number, oy: number) =>
      [d.g.localToWorld(new THREE.Vector3(x, y, 0)), new THREE.Vector3(ox, oy, 0).transformDirection(d.g.matrixWorld)] as const;
    const link = (w: Wire, A: ReturnType<typeof at>, B: ReturnType<typeof at>, sag: number) => buildWire(w, A[0], A[1], B[0], B[1], sag);
    if (portrait) {
      link(wires[0]!, at(app, 0.6, -app.h / 2, 0, -1), at(site, -1.2, hh, 0, 1), -0.2);
      link(wires[1]!, at(site, 1.6, -hh, 0, -1), at(phone, 0, phone.h / 2, 0, 1), 0.3);
    } else {
      // app → site : les deux fiches sous les écrans, le câble pend entre elles
      link(wires[0]!, at(app, app.w / 2 - 0.55, -app.h / 2, 0, -1), at(site, -hw + 0.75, -hh, 0, -1), 0.25);
      link(wires[1]!, at(site, hw, -0.6, 1, 0), at(phone, -phone.w / 2, -0.2, -1, 0), 1.0);
    }
    // poses caméra (vue d'ensemble → vol de la carte → vente → recul)
    const P: [V3, V3][] = portrait
      ? [[[0, 4.6, 24], [0, 3.6, 0]], [[-0.8, 5.4, 18.5], [-0.4, 4.6, 0.4]], [[0.4, 4.2, 18], [0.2, 3.6, 0.3]], [[1.0, 3.0, 18.5], [0.5, 2.8, 0.5]], [[0, 4.8, 25], [0, 3.6, 0]]]
      : [[[0, 4.8, 19.2], [-0.1, 2.5, 0]], [[-2.6, 4.2, 14.6], [-1.4, 2.7, 0.5]], [[0.6, 3.6, 13.6], [0.3, 2.8, 0.2]], [[0.8, 3.9, 15.6], [0.1, 2.6, 0.5]], [[0, 5.0, 17.4], [0, 2.5, 0]]];
    keys.length = 0;
    P.forEach(([p, t]) => keys.push({ pos: new THREE.Vector3(...p), tgt: new THREE.Vector3(...t) }));
    camPath = new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, 'centripetal');
    tgtPath = new THREE.CatmullRomCurve3(keys.map((k) => k.tgt), false, 'centripetal');
  }

  // —— États des écrans
  let stages: [Stage, Stage, Stage] = [-1 as Stage, -1 as Stage, -1 as Stage];
  function setStages(s: Stage, a: Stage, p: Stage) {
    if (s !== stages[0]) { drawSiteScreen(siteScr.g, F, s); siteScr.t.needsUpdate = true; if (s > stages[0] && stages[0] >= 0) burst(slotWorld(), s === 2 ? 8 : 14); }
    if (a !== stages[1]) { drawAppScreen(appScr.g, F, a); appScr.t.needsUpdate = true; if (a === 2 && stages[1] === 1) burst(app.g.localToWorld(px(app, APP.w, APP.h, 700, 640, 0.05)), 10); }
    if (p !== stages[2]) { drawPhoneScreen(phoneScr.g, F, p); phoneScr.t.needsUpdate = true; }
    stages = [s, a, p];
  }
  const slotWorld = () => site.g.localToWorld(px(site, SITE.w, SITE.h, SLOT.x + SLOT.w / 2, SLOT.y + SLOT.h / 2, 0.05));

  // —— Animation
  let W = 1, H = 1, target = 0, cur = 0, ptx = 0, pty = 0, cpx = 0, cpy = 0, raf = 0, elapsed = 0;
  const clock = new THREE.Clock(false);
  let dpr = soft ? 1 : Math.min(window.devicePixelRatio, touch ? 1.25 : 1.75);
  renderer.setPixelRatio(dpr);
  let warm = 0, sampleT = 0, sampleN = 0;
  function adapt(dt: number) {
    if (warm < 40) { warm++; return; }
    sampleT += dt; sampleN++;
    if (sampleN < 60) return;
    if (sampleT / sampleN > 1 / 48 && dpr > 1) { dpr = Math.max(1, dpr - 0.375); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); warm = 0; }
    sampleT = sampleN = 0;
  }
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qSpin = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const startPos = new THREE.Vector3(), endPos = new THREE.Vector3(), ctrl = new THREE.Vector3();

  function step(p: number, dt: number) {
    const B = SITE_BEATS;
    // caméra
    camPath.getPoint(smooth(p) * 0.5 + p * 0.5, tmp);
    tgtPath.getPoint(smooth(p) * 0.5 + p * 0.5, tmp2);
    camera.position.copy(tmp);
    camera.position.x += cpx * 0.5;
    camera.position.y += cpy * 0.3;
    camera.lookAt(tmp2);
    // au début, le titre occupe le bas de l'écran : la scène remonte, puis redescend quand les légendes (plus courtes) prennent le relais
    const lift = portrait ? 0.14 - 0.04 * smooth(p / 0.15) : 0.14 - 0.08 * smooth(p / 0.15);
    camera.setViewOffset(W, H, 0, H * lift, W, H);

    // vol de la carte : de la ligne de l'app à la case du site, en arc, avec un tour sur elle-même
    const f = seg(p, B.flyFrom, B.flyTo);
    card.visible = f > 0 && f < 1;
    if (card.visible) {
      const e = smooth(f);
      app.g.localToWorld(startPos.copy(px(app, APP.w, APP.h, APP_ROW.x + 200, APP_ROW.y + 35, 0.08)));
      endPos.copy(slotWorld());
      ctrl.copy(startPos).lerp(endPos, 0.5); ctrl.y += portrait ? 1.0 : 2.4; ctrl.z += 2.2;
      const u = 1 - e;
      card.position.set(
        u * u * startPos.x + 2 * u * e * ctrl.x + e * e * endPos.x,
        u * u * startPos.y + 2 * u * e * ctrl.y + e * e * endPos.y,
        u * u * startPos.z + 2 * u * e * ctrl.z + e * e * endPos.z,
      );
      qa.copy(app.g.quaternion); qb.copy(site.g.quaternion);
      card.quaternion.slerpQuaternions(qa, qb, e);
      qSpin.setFromAxisAngle(Y, reduced ? 0 : Math.sin(e * Math.PI * 2) * 0.35);
      card.quaternion.multiply(qSpin);
      card.scale.setScalar((0.35 + 0.65 * e) * (1 + Math.sin(e * Math.PI) * 0.25));
    }

    // vente : téléphone → site → app
    const s = seg(p, B.saleFrom, B.saleTo);
    order.visible = orderCore.visible = s > 0 && s < 1;
    if (order.visible) {
      if (s < 0.5) wires[1]!.curve.getPoint(1 - smooth(s / 0.5), tmp);
      else wires[0]!.curve.getPoint(1 - smooth((s - 0.5) / 0.5), tmp);
      order.position.copy(tmp); orderCore.position.copy(tmp);
      const pulse = 1 + Math.sin(elapsed * 10) * 0.12;
      order.scale.setScalar(0.7 * pulse);
    }
    const published = p >= B.flyTo;
    setStages(!published ? 0 : s < 0.5 ? 1 : 2, !published ? 0 : s < 1 ? 1 : 2, !published ? 0 : s <= 0.02 ? 1 : 2);

    // étincelles au repos (coupées en mouvement réduit et pendant la vente pour la lisibilité)
    const idle = !reduced && !soft;
    // flux dans les câbles : de l'app vers le site, du site vers le téléphone ; ralenti pendant la vente
    if (idle) wires.forEach((w) => { if (w.flow) w.flow.offset.x -= dt * (order.visible ? 0.2 : 0.55); });
    sparks.forEach((k) => {
      const show = idle && !order.visible;
      k.s.visible = k.core.visible = show;
      if (!show) return;
      let t = (k.off + elapsed * k.sp) % 1;
      if (k.dir < 0) t = 1 - t;
      wires[k.wire]!.curve.getPoint(t, tmp);
      k.s.position.copy(tmp); k.core.position.copy(tmp);
      const fade = Math.min(1, Math.min(t, 1 - t) * 8);
      k.s.scale.setScalar(0.32 * fade); k.core.scale.setScalar(fade);
    });
    // décor
    if (idle) decor.forEach((d) => {
      d.m.position.y = d.base.y + Math.sin(elapsed * d.sp + d.ph) * 0.18;
      d.m.rotation.y += dt * d.sp * 0.6;
      d.m.rotation.x += dt * d.sp * 0.2;
    });
    // éclats
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]!;
      b.life += dt;
      const t = b.life / 0.9;
      b.s.position.copy(b.at).addScaledVector(b.v, smooth(t) * 0.7);
      (b.s.material as THREE.SpriteMaterial).opacity = 1 - t;
      b.s.scale.setScalar(0.22 * (1 - t * 0.5));
      if (t >= 1) { scene.remove(b.s); (b.s.material as THREE.SpriteMaterial).dispose(); bursts.splice(i, 1); }
    }
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.1);
    elapsed += dt;
    const k = (f: number) => (reduced ? 1 : 1 - Math.pow(1 - f, dt * 60));
    cur += (target - cur) * k(0.08);
    if (!reduced) { cpx += (ptx - cpx) * k(0.05); cpy += (pty - cpy) * k(0.05); }
    step(cur, dt);
    adapt(raw);
    renderer.render(scene, camera);
  }

  function resize(w: number, h: number) {
    W = w; H = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 700 ? 40 : 30;
    camera.updateProjectionMatrix();
    const nowPortrait = w / h < 0.85;
    if (nowPortrait !== portrait || !camPath) { portrait = nowPortrait; layout(); }
    // recul si l'écran est plus étroit que prévu (le cadrage est pensé pour 16:9 en paysage, 9:19 en portrait)
    const ref = portrait ? 0.48 : 1.7;
    const back = Math.max(1, ref / camera.aspect) ** (portrait ? 0.9 : 0.75);
    camera.zoom = 1 / back;
    camera.updateProjectionMatrix();
    if (!raf) { step(cur, 0); renderer.render(scene, camera); }
  }

  return {
    setProgress(p: number) { target = p; if (reduced) cur = p; },
    jump(p: number) { target = cur = p; },
    setPointer(x: number, y: number) { ptx = x; pty = y; },
    resize,
    start() { if (!raf) { clock.start(); warm = 0; sampleT = sampleN = 0; frame(); } },
    stop() { cancelAnimationFrame(raf); raf = 0; clock.stop(); },
    dispose() {
      cancelAnimationFrame(raf);
      wires.forEach(disposeWire);
      bursts.forEach((b) => (b.s.material as THREE.SpriteMaterial).dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
export type SiteScene = ReturnType<typeof createSiteScene>;
