'use client';
/**
 * Galerie de la fiche produit.
 * - Carrousel : on glisse à la souris comme au doigt (la piste suit, puis se pose sur la photo voisine selon la
 *   distance ou l'élan) ; vignettes sur grand écran, tirets sur téléphone ; flèches du clavier.
 * - Un clic (ou une touche) ouvre la vue plein écran : photo entière sur fond noir, vignettes, flèches, clavier.
 *   Zoom au clic, au double appui, à la molette, au pincement et aux boutons + / − ; quand la photo est agrandie,
 *   on la déplace en la glissant. Le zoom va jusqu'à 1,5 × la taille réelle de la photo : une photo qui n'est pas
 *   plus grande que l'écran ne se zoome pas (pas d'agrandissement flou).
 * Mouvement réduit : pas d'animation, les gestes restent.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SiteImage } from '@orfesync/site-kit';
import { SiteImg, fullSrc } from '@/core/components';

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const SETTLE_MS = 700;
const ZOOM_MS = 450;
const TAP = 6; // px : en deçà, c'est un clic, pas un glisser

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clampI = (i: number, count: number) => Math.max(0, Math.min(count - 1, i));

/** Place la piste sur la photo `index`, décalée de `dx` px pendant un glisser ; animée ou non. */
function place(track: HTMLElement, index: number, dx = 0, animate = false) {
  track.style.transition = animate && !reduced() ? `transform ${SETTLE_MS}ms ${EASE}` : 'none';
  track.style.transform = `translate3d(calc(${-index * 100}% + ${dx}px), 0, 0)`;
}
/** Résistance aux bords (première et dernière photo). */
const rubber = (index: number, count: number, dx: number) => ((index === 0 && dx > 0) || (index === count - 1 && dx < 0) ? dx * 0.3 : dx);
/** Photo d'arrivée d'un glisser : au-delà de 15 % de la largeur ou avec assez d'élan. */
function resolve(index: number, count: number, dx: number, vx: number, width: number) {
  if (dx < -width * 0.15 || vx < -0.45) return clampI(index + 1, count);
  if (dx > width * 0.15 || vx > 0.45) return clampI(index - 1, count);
  return index;
}

/** Index courant, voisins chargés à l'avance. */
function useSeen(index: number, count: number) {
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0, 1]));
  useEffect(() => {
    setSeen((s) => ([index - 1, index, index + 1].every((i) => i < 0 || i >= count || s.has(i)) ? s : new Set([...s, index - 1, index, index + 1])));
  }, [index, count]);
  return seen;
}

function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}

const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.2">
    <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
);
const Loupe = ({ minus }: { minus?: boolean }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.2">
    <circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5M8 10.5h5" />{!minus && <path d="M10.5 8v5" />}
  </svg>
);

/* ------------------------------------------------------------------------------------------------ Carrousel */

export function Gallery({ images, name }: { images: SiteImage[]; name: string }) {
  const count = images.length;
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const seen = useSeen(index, count);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const go = useCallback((i: number) => setIndex(clampI(i, count)), [count]);
  const state = useLatest({ index, count, go, open: () => setOpen(true) });

  const placed = useRef(false);
  useLayoutEffect(() => {
    if (track.current) place(track.current, index, 0, placed.current);
    placed.current = true;
  }, [index]);

  // Glisser (souris, doigt, stylet) ; défilement vertical de la page laissé au navigateur (touch-action: pan-y).
  useEffect(() => {
    const vp = viewport.current;
    const tr = track.current;
    if (!vp || !tr) return;
    let id: number | null = null;
    let x0 = 0, y0 = 0, lx = 0, lt = 0, vx = 0, dragging = false;
    const down = (e: PointerEvent) => {
      if (id !== null || e.button !== 0 || (e.target as Element).closest('button')) return;
      id = e.pointerId; x0 = lx = e.clientX; y0 = e.clientY; lt = e.timeStamp; vx = 0; dragging = false;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0;
      if (!dragging) {
        if (Math.abs(dx) < TAP) return;
        if (Math.abs(e.clientY - y0) > Math.abs(dx)) { id = null; return; }
        dragging = true;
        vp.setPointerCapture(e.pointerId);
        vp.classList.add('is-dragging');
      }
      const dt = e.timeStamp - lt;
      if (dt > 0) vx = 0.8 * ((e.clientX - lx) / dt) + 0.2 * vx;
      lx = e.clientX; lt = e.timeStamp;
      const { index, count } = state.current;
      place(tr, index, rubber(index, count, dx));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      const { index, count, go, open } = state.current;
      if (!dragging) { if (e.type === 'pointerup') open(); return; }
      vp.classList.remove('is-dragging');
      const next = e.type === 'pointercancel' ? index : resolve(index, count, e.clientX - x0, e.timeStamp - lt > 90 ? 0 : vx, vp.clientWidth);
      place(tr, next, 0, true);
      go(next);
    };
    const noDrag = (e: Event) => e.preventDefault();
    vp.addEventListener('pointerdown', down);
    vp.addEventListener('pointermove', move);
    vp.addEventListener('pointerup', up);
    vp.addEventListener('pointercancel', up);
    vp.addEventListener('dragstart', noDrag);
    return () => {
      vp.removeEventListener('pointerdown', down);
      vp.removeEventListener('pointermove', move);
      vp.removeEventListener('pointerup', up);
      vp.removeEventListener('pointercancel', up);
      vp.removeEventListener('dragstart', noDrag);
    };
  }, [state]);

  if (!count) return <div className="cap-gallery-main cap-tile__placeholder" aria-hidden="true" />;
  const multi = count > 1;
  return (
    <div className="cap-pgallery">
      <div
        ref={viewport}
        className="cap-pgallery__viewport"
        tabIndex={0}
        role="region"
        aria-roledescription="carrousel"
        aria-label={`Photos de ${name} : flèches pour changer de photo, Entrée pour agrandir`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
          else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); }
        }}
      >
        <div ref={track} className="cap-pgallery__track">
          {images.map((img, i) => (
            <figure key={img.url} className="cap-pgallery__slide" aria-label={`Photo ${i + 1} sur ${count}`} aria-hidden={i !== index || undefined}>
              <SiteImg image={img} ratio="4/5" eager={i === 0} loading={seen.has(i) ? 'eager' : 'lazy'} alt={img.alt ?? (i === 0 ? name : `${name}, photo ${i + 1}`)} sizes="(min-width: 900px) 50vw, 100vw" />
            </figure>
          ))}
        </div>
      </div>
      {multi && (
        <>
          <div className="cap-pgallery__dots" aria-hidden="true">
            {images.map((_, i) => <span key={i} className={i === index ? 'is-on' : ''} />)}
          </div>
          <ul className="cap-pgallery__thumbs">
            {images.map((img, i) => (
              <li key={img.url}>
                <button type="button" onClick={() => go(i)} aria-label={`Voir la photo ${i + 1}`} aria-current={i === index ? 'true' : undefined} className="cap-pgallery__thumb">
                  <SiteImg image={img} ratio="1/1" sizes="88px" alt="" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Lightbox images={images} name={name} index={index} go={go} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ Plein écran */

type Z = { s: number; x: number; y: number };
type Geo = { img: HTMLImageElement; cx: number; cy: number; bw: number; bh: number; cw: number; ch: number; native: number; max: number };

function Lightbox({ images, name, index, go, open, onClose }: { images: SiteImage[]; name: string; index: number; go: (i: number) => void; open: boolean; onClose: () => void }) {
  const count = images.length;
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLUListElement>(null);
  const imgs = useRef<(HTMLImageElement | null)[]>([]);
  const z = useRef<Z>({ s: 1, x: 0, y: 0 });
  const zoomedRef = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const [canZoom, setCanZoom] = useState(false);
  const seen = useSeen(index, count);
  const cur = useLatest(index);

  /** Géométrie de la photo affichée : boîte, photo réellement dessinée (object-fit: contain), zoom maximal. */
  const geo = useCallback((): Geo | null => {
    const img = imgs.current[cur.current];
    const vp = viewport.current;
    if (!img || !vp || !img.naturalWidth) return null;
    const r = vp.getBoundingClientRect();
    const bw = img.offsetWidth, bh = img.offsetHeight;
    const fit = Math.min(bw / img.naturalWidth, bh / img.naturalHeight);
    return { img, cx: r.left + img.offsetLeft + bw / 2, cy: r.top + img.offsetTop + bh / 2, bw, bh, cw: img.naturalWidth * fit, ch: img.naturalHeight * fit, native: 1 / fit, max: Math.min(6, 1.5 / fit) };
  }, [cur]);

  const bound = (g: Geo, s: number, x: number, y: number): Z => {
    const lx = Math.max(0, (g.cw * s - g.bw) / 2), ly = Math.max(0, (g.ch * s - g.bh) / 2);
    return { s, x: Math.max(-lx, Math.min(lx, x)), y: Math.max(-ly, Math.min(ly, y)) };
  };
  const apply = useCallback((img: HTMLImageElement, next: Z, animate: boolean) => {
    z.current = next;
    img.style.transition = animate && !reduced() ? `transform ${ZOOM_MS}ms ${EASE}` : 'none';
    img.style.transform = next.s === 1 && !next.x && !next.y ? '' : `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.s})`;
    const on = next.s > 1.01;
    if (on !== zoomedRef.current) { zoomedRef.current = on; setZoomed(on); }
  }, []);
  /** Zoom vers `s`, le point (px, py) de l'écran restant sous le doigt ou le pointeur. */
  const zoomTo = useCallback((s: number, px?: number, py?: number, animate = true) => {
    const g = geo();
    if (!g) return;
    const t = Math.max(1, Math.min(g.max, s));
    const ax = (px ?? g.cx) - g.cx, ay = (py ?? g.cy) - g.cy;
    const k = t / z.current.s;
    apply(g.img, bound(g, t, ax - (ax - z.current.x) * k, ay - (ay - z.current.y) * k), animate);
  }, [geo, apply]);
  const refreshZoomable = useCallback(() => {
    const g = geo();
    setCanZoom(!!g && g.native > 1.1);
  }, [geo]);
  const resetZoom = useCallback(() => {
    imgs.current.forEach((img) => { if (img) { img.style.transition = 'none'; img.style.transform = ''; } });
    z.current = { s: 1, x: 0, y: 0 };
    if (zoomedRef.current) { zoomedRef.current = false; setZoomed(false); }
  }, []);

  // Ouverture / fermeture ; page figée derrière.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const html = document.documentElement;
    if (open && !d.open) {
      d.showModal();
      html.classList.add('cap-lb-open');
    }
    if (!open && d.open) d.close();
    if (!open) { html.classList.remove('cap-lb-open'); resetZoom(); }
    return () => html.classList.remove('cap-lb-open');
  }, [open, cur, resetZoom]);

  // Changement de photo : piste animée (posée sans animation à l'ouverture), zoom remis à zéro, vignette active
  // ramenée dans le champ.
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    const animate = wasOpen.current;
    wasOpen.current = open;
    if (!open) return;
    resetZoom();
    if (track.current) place(track.current, index, 0, animate);
    refreshZoomable();
    const t = thumbs.current?.children[index] as HTMLElement | undefined;
    t?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduced() ? 'auto' : 'smooth' });
  }, [index, open, resetZoom, refreshZoomable]);

  const state = useLatest({ index, count, go, onClose, zoomTo, geo, apply, bound, refreshZoomable, resetZoom });

  // Gestes : glisser (changer de photo), déplacer (photo agrandie), pincer, double appui, molette.
  useEffect(() => {
    if (!open) return;
    const vp = viewport.current;
    const tr = track.current;
    if (!vp || !tr) return;
    const pts = new Map<number, { x: number; y: number }>();
    let mode: 'none' | 'swipe' | 'pan' | 'pinch' = 'none';
    let x0 = 0, y0 = 0, lx = 0, lt = 0, vx = 0, moved = false;
    let z0: Z = { s: 1, x: 0, y: 0 };
    let d0 = 1, m0 = { x: 0, y: 0 };
    let lastTap = { t: 0, x: 0, y: 0 };
    let lastWheelNav = 0;
    const two = () => { const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };

    const tap = (e: PointerEvent) => {
      const s = state.current;
      const g = s.geo();
      const zoomable = !!g && g.native > 1.1;
      const toggle = () => {
        if (!g || !zoomable) return;
        if (z.current.s > 1.01) s.zoomTo(1);
        else s.zoomTo(Math.max(2, g.native), e.clientX, e.clientY);
      };
      if (e.pointerType === 'mouse') {
        // Clic hors de la photo (fond noir), sans zoom : fermer.
        const outside = !g || Math.abs(e.clientX - g.cx) > g.cw / 2 || Math.abs(e.clientY - g.cy) > g.ch / 2;
        if (outside && z.current.s <= 1.01) { s.onClose(); return; }
        toggle();
        return;
      }
      if (e.timeStamp - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        lastTap = { t: 0, x: 0, y: 0 };
        toggle();
      } else lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest('button')) return;
      vp.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        if (mode === 'swipe') { vp.classList.remove('is-dragging'); place(tr, state.current.index, 0, true); }
        const { d, m } = two();
        mode = 'pinch'; d0 = d; m0 = m; z0 = { ...z.current }; moved = true;
      } else if (pts.size === 1) {
        mode = z.current.s > 1.01 ? 'pan' : 'swipe';
        x0 = lx = e.clientX; y0 = e.clientY; lt = e.timeStamp; vx = 0; moved = false; z0 = { ...z.current };
      }
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const s = state.current;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!moved && Math.hypot(dx, dy) < TAP && mode !== 'pinch') return;
      if (!moved) { moved = true; vp.classList.add('is-dragging'); }
      if (mode === 'swipe') {
        const dt = e.timeStamp - lt;
        if (dt > 0) vx = 0.8 * ((e.clientX - lx) / dt) + 0.2 * vx;
        lx = e.clientX; lt = e.timeStamp;
        place(tr, s.index, rubber(s.index, s.count, dx));
      } else if (mode === 'pan') {
        const g = s.geo();
        if (g) s.apply(g.img, s.bound(g, z0.s, z0.x + dx, z0.y + dy), false);
      } else if (mode === 'pinch' && pts.size === 2) {
        const g = s.geo();
        if (!g) return;
        const { d, m } = two();
        const sc = Math.max(0.85, Math.min(g.max * 1.25, z0.s * (d / d0)));
        const qx = (m0.x - g.cx - z0.x) / z0.s, qy = (m0.y - g.cy - z0.y) / z0.s;
        s.apply(g.img, s.bound(g, sc, m.x - g.cx - qx * sc, m.y - g.cy - qy * sc), false);
      }
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      const s = state.current;
      if (mode === 'pinch') {
        if (pts.size === 0) {
          vp.classList.remove('is-dragging');
          mode = 'none';
          const g = s.geo();
          if (g) {
            const t = Math.max(1, Math.min(g.max, z.current.s));
            const k = t / z.current.s;
            s.apply(g.img, s.bound(g, t, z.current.x * k, z.current.y * k), true);
          }
        }
        return;
      }
      vp.classList.remove('is-dragging');
      const was = mode;
      mode = 'none';
      if (!moved) { if (e.type === 'pointerup') tap(e); return; }
      if (was === 'swipe') {
        const next = e.type === 'pointercancel' ? s.index : resolve(s.index, s.count, e.clientX - x0, e.timeStamp - lt > 90 ? 0 : vx, vp.clientWidth);
        place(tr, next, 0, true);
        s.go(next);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = state.current;
      // Défilement horizontal du pavé tactile sans zoom : photo voisine.
      if (z.current.s <= 1.01 && !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) {
        if (Math.abs(e.deltaX) > 30 && e.timeStamp - lastWheelNav > 500) { lastWheelNav = e.timeStamp; s.go(s.index + Math.sign(e.deltaX)); }
        return;
      }
      s.zoomTo(z.current.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY, false);
    };
    const noDrag = (e: Event) => e.preventDefault();
    const resize = () => { state.current.resetZoom(); place(tr, state.current.index); state.current.refreshZoomable(); };
    vp.addEventListener('pointerdown', down);
    vp.addEventListener('pointermove', move);
    vp.addEventListener('pointerup', up);
    vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', wheel, { passive: false });
    vp.addEventListener('dragstart', noDrag);
    window.addEventListener('resize', resize);
    return () => {
      vp.removeEventListener('pointerdown', down);
      vp.removeEventListener('pointermove', move);
      vp.removeEventListener('pointerup', up);
      vp.removeEventListener('pointercancel', up);
      vp.removeEventListener('wheel', wheel);
      vp.removeEventListener('dragstart', noDrag);
      window.removeEventListener('resize', resize);
    };
  }, [open, state]);

  return (
    <dialog
      ref={dialog}
      className="cap-lb"
      aria-label={`Photos de ${name}`}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
        else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomTo(z.current.s * 1.6); }
        else if (e.key === '-') { e.preventDefault(); zoomTo(z.current.s / 1.6); }
      }}
    >
      {open && (
        <>
          <div className="cap-lb__bar">
            <p className="cap-lb__count" aria-live="polite">{index + 1} / {count}</p>
            <div className="cap-lb__tools">
              {canZoom && (
                <>
                  <button type="button" className="cap-lb__btn" onClick={() => zoomTo(z.current.s / 1.6)} disabled={!zoomed} aria-label="Réduire"><Loupe minus /></button>
                  <button type="button" className="cap-lb__btn" onClick={() => zoomTo(z.current.s * 1.6)} aria-label="Agrandir"><Loupe /></button>
                </>
              )}
              <button type="button" className="cap-lb__btn" onClick={onClose} aria-label="Fermer" autoFocus>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M5 5l14 14M19 5L5 19" /></svg>
              </button>
            </div>
          </div>
          <div ref={viewport} className={`cap-lb__viewport${zoomed ? ' is-zoomed' : ''}${canZoom ? '' : ' no-zoom'}`}>
            <div ref={track} className="cap-lb__track">
              {images.map((img, i) => (
                <div key={img.url} className="cap-lb__slide" aria-hidden={i !== index || undefined}>
                  {seen.has(i) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      ref={(el) => { imgs.current[i] = el; }}
                      className="cap-lb__img"
                      src={fullSrc(img)}
                      alt={img.alt ?? `${name}, photo ${i + 1}`}
                      draggable={false}
                      decoding="async"
                      onLoad={() => { if (i === cur.current) refreshZoomable(); }}
                    />
                  )}
                </div>
              ))}
            </div>
            {count > 1 && (
              <>
                <button type="button" className="cap-lb__nav cap-lb__nav--prev" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Photo précédente"><Chevron dir="left" /></button>
                <button type="button" className="cap-lb__nav cap-lb__nav--next" onClick={() => go(index + 1)} disabled={index === count - 1} aria-label="Photo suivante"><Chevron dir="right" /></button>
              </>
            )}
          </div>
          {count > 1 && (
            <ul ref={thumbs} className="cap-lb__thumbs">
              {images.map((img, i) => (
                <li key={img.url}>
                  <button type="button" className="cap-lb__thumb" onClick={() => go(i)} aria-label={`Voir la photo ${i + 1}`} aria-current={i === index ? 'true' : undefined}>
                    <SiteImg image={img} ratio="1/1" sizes="64px" alt="" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </dialog>
  );
}

