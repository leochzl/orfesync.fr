'use client';
import { useEffect, useRef, useState } from 'react';
import { CameraOff, Flashlight, Keyboard, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from './ui/input';
import { Button } from './ui/button';

// BarcodeDetector (Chrome Android, Safari récent) : absent des types DOM de TypeScript.
interface DetectedBarcode { rawValue: string }
interface BarcodeDetectorLike { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> }
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

let audio: AudioContext | null = null;
/** Retour sonore et haptique d'une lecture : bip aigu (ok) ou grave (erreur / inconnue) + vibration. */
export function scanFeedback(ok = true) {
  try {
    navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
  } catch {}
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    void audio.resume?.();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = ok ? 1760 : 330;
    gain.gain.value = 0.06;
    osc.connect(gain).connect(audio.destination);
    const t = audio.currentTime;
    osc.start(t);
    osc.stop(t + (ok ? 0.08 : 0.22));
  } catch {}
}

type CamState = 'starting' | 'running' | 'denied' | 'unavailable' | 'error';

/**
 * Vue caméra qui lit les QR codes en continu (docs/4_UI_UX.md §5.7).
 * - `onCode(text)` est appelé à chaque code lu ; un même code n'est pas relu avant `cooldownMs`.
 * - Bip + vibration à chaque lecture (`feedback={false}` pour les gérer soi-même, ex. bip d'erreur si la pièce est inconnue).
 * - BarcodeDetector natif quand il existe, sinon jsQR (chargé à la demande).
 * - `paused` coupe l'analyse (la caméra reste ouverte). `children` s'affiche par-dessus la vidéo.
 */
export function ScanView({
  onCode,
  paused = false,
  cooldownMs = 2000,
  feedback = true,
  className,
  children,
}: {
  onCode: (text: string) => void;
  paused?: boolean;
  cooldownMs?: number;
  feedback?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CamState>('starting');
  const [flash, setFlash] = useState(0);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  const opts = useRef({ paused, cooldownMs, feedback });
  opts.current = { paused, cooldownMs, feedback };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let busy = false;
    let lastScanAt = 0;
    const seen = new Map<string, number>();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let detector: BarcodeDetectorLike | null = null;
    let jsqr: ((data: Uint8ClampedArray, w: number, h: number, o?: { inversionAttempts?: 'dontInvert' | 'attemptBoth' }) => { data: string } | null) | null = null;

    const emit = (text: string) => {
      const now = Date.now();
      const prev = seen.get(text);
      if (prev && now - prev < opts.current.cooldownMs) return;
      seen.set(text, now);
      if (opts.current.feedback) scanFeedback(true);
      setFlash((f) => f + 1);
      cb.current(text);
    };

    const detect = async (v: HTMLVideoElement): Promise<string | null> => {
      if (detector) {
        const codes = await detector.detect(v);
        return codes[0]?.rawValue ?? null;
      }
      if (!jsqr || !ctx || !v.videoWidth) return null;
      const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * k);
      canvas.height = Math.round(v.videoHeight * k);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsqr(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
    };

    const loop = () => {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      const v = video.current;
      const now = performance.now();
      if (!v || busy || opts.current.paused || v.readyState < 2 || now - lastScanAt < 120) return;
      lastScanAt = now;
      busy = true;
      detect(v)
        .then((text) => { if (text && !stopped) emit(text); })
        .catch(() => {})
        .finally(() => { busy = false; });
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('unavailable');
        return;
      }
      try {
        const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor & { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
        if (BD && (!BD.getSupportedFormats || (await BD.getSupportedFormats()).includes('qr_code'))) detector = new BD({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
      if (!detector) jsqr = (await import('jsqr')).default;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        if (stopped) return;
        setState((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : (e as DOMException)?.name === 'NotFoundError' ? 'unavailable' : 'error');
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      try {
        const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        if (caps?.torch) setTorch({ available: true, on: false });
      } catch {}
      const v = video.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      setState('running');
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
    };
  }, []);

  const toggleTorch = async () => {
    const t = trackRef.current;
    if (!t) return;
    const on = !torch.on;
    try {
      await t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch({ available: true, on });
    } catch {}
  };

  return (
    <div className={cn('relative overflow-hidden bg-black', className)}>
      <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" />
      {state === 'running' && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div key={flash} className={cn('size-[min(62vw,280px)] border-2 border-white/80 shadow-[0_0_0_100vmax_rgba(0,0,0,0.35)]', flash > 0 && 'animate-[ofs-scan-flash_350ms_ease-out]')} />
        </div>
      )}
      {state !== 'running' && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/90">
          {state === 'starting' ? (
            <Loader2 className="size-7 animate-spin" />
          ) : (
            <div className="max-w-xs space-y-2">
              <CameraOff className="mx-auto size-8" />
              <p className="font-medium">
                {state === 'denied' ? 'L’accès à l’appareil photo est refusé.' : state === 'unavailable' ? 'Aucun appareil photo disponible.' : 'L’appareil photo n’a pas pu démarrer.'}
              </p>
              <p className="text-[13px] text-white/70">
                {state === 'denied' ? 'Autorisez la caméra pour ce site dans les réglages du navigateur, ou saisissez la référence à la main.' : 'Saisissez la référence à la main.'}
              </p>
            </div>
          )}
        </div>
      )}
      {torch.available && (
        <button type="button" onClick={toggleTorch} aria-label={torch.on ? 'Éteindre la lampe' : 'Allumer la lampe'} className={cn('absolute right-3 top-3 grid size-11 place-items-center rounded-full border border-white/30 text-white', torch.on ? 'bg-white/30' : 'bg-black/40')}>
          <Flashlight className="size-5" />
        </button>
      )}
      <style>{`@keyframes ofs-scan-flash { 0% { border-color: rgb(134 239 172); transform: scale(1.04); } 100% { border-color: rgba(255,255,255,.8); transform: scale(1); } }`}</style>
      {children}
    </div>
  );
}

/** Saisie manuelle d'une référence (toujours proposée à côté du scanner). */
export function ManualCodeInput({ onSubmit, placeholder = 'Référence (ex. TL-26A-0012)', className, autoFocus }: { onSubmit: (text: string) => void; placeholder?: string; className?: string; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  return (
    <form
      className={cn('flex gap-2', className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onSubmit(text.trim());
        setText('');
      }}
    >
      <div className="relative flex-1">
        <Keyboard className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} autoCapitalize="characters" autoComplete="off" spellCheck={false} className="pl-8 font-mono uppercase" />
      </div>
      <Button type="submit" variant="outline">OK</Button>
    </form>
  );
}
