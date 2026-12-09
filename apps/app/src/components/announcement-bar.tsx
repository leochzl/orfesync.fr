'use client';
import { useEffect, useState } from 'react';
import { Megaphone, PartyPopper, AlertTriangle, X, ArrowUpRight } from 'lucide-react';
import { useAccount } from '@/lib/account';
import { cn } from '@/lib/utils';

type Announcement = { id: string; title: string | null; message: string; tone: string; linkUrl: string | null; linkLabel: string | null };
const KEY = 'ofs-dismissed-announcements';

const TONE = {
  info: { box: 'border-lav-200 bg-lav-50', icon: Megaphone, iconColor: 'text-lav-600' },
  success: { box: 'border-success/30 bg-success-soft', icon: PartyPopper, iconColor: 'text-success' },
  warning: { box: 'border-warning/40 bg-warning-soft', icon: AlertTriangle, iconColor: 'text-warning' },
} as const;

const dismissed = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; }
};
/** Lien sûr : chemin interne ou http(s) uniquement. */
const safeHref = (u: string | null) => (u && (/^https?:\/\//i.test(u) || u.startsWith('/')) ? u : null);

/** Bandeaux publiés depuis l'admin (docs/15_ADMIN.md §4) : fermables, mémorisé sur cet appareil. */
export function AnnouncementBar() {
  const authed = useAccount((s) => s.status === 'authenticated' && !s.offline);
  const [items, setItems] = useState<Announcement[]>([]);
  useEffect(() => {
    if (!authed) return;
    let alive = true;
    void fetch('/api/announcements', { cache: 'no-store', credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { announcements: [] }))
      .then((j: { announcements: Announcement[] }) => {
        if (!alive) return;
        const hidden = new Set(dismissed());
        setItems(j.announcements.filter((a) => !hidden.has(a.id)));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [authed]);

  const close = (id: string) => {
    setItems((l) => l.filter((a) => a.id !== id));
    try { localStorage.setItem(KEY, JSON.stringify([...dismissed(), id].slice(-50))); } catch {}
  };

  if (!items.length) return null;
  return (
    <div className="no-print mb-5 space-y-2">
      {items.map((a) => {
        const t = TONE[a.tone as keyof typeof TONE] ?? TONE.info;
        const href = safeHref(a.linkUrl);
        return (
          <div key={a.id} className={cn('flex items-start gap-3 border px-4 py-3 text-[13.5px] shadow-sheet', t.box)} role="status">
            <t.icon className={cn('mt-0.5 size-4 shrink-0', t.iconColor)} />
            <div className="min-w-0 flex-1">
              {a.title && <p className="font-medium">{a.title}</p>}
              <p className={cn(a.title && 'text-foreground/80')}>{a.message}</p>
              {href && (
                <a href={href} target={href.startsWith('/') ? undefined : '_blank'} rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-mono text-[12.5px] font-medium text-primary-strong hover:underline">
                  {a.linkLabel || 'En savoir plus'} <ArrowUpRight className="size-3.5" />
                </a>
              )}
            </div>
            <button onClick={() => close(a.id)} className="-m-1 grid size-8 shrink-0 place-items-center text-muted-foreground hover:bg-white/60 hover:text-foreground pointer-coarse:size-11" aria-label="Masquer cette annonce">
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
