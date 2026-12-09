/**
 * Notifications SERVEUR d'OrfèSync : uniquement des e-mails de sécurité et d'abonnement (toujours envoyés).
 * Le serveur ne connaît aucune donnée de l'atelier (stock, clients, factures) : textes génériques seulement.
 * Les rappels du quotidien (dépôts, impayés, URSSAF…) vivent dans « Ma journée », sur l'appareil.
 */
export type ServerEventKind = 'signin_new' | 'password_changed' | 'payment_failed';

/** Date/heure de Paris (le serveur tourne en UTC). */
export function parisParts(d = new Date()): { date: string; weekday: number; hour: number; minute: number } {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  const wd = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].indexOf(parts.weekday!) + 1;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, weekday: wd || 1, hour: Number(parts.hour), minute: Number(parts.minute) };
}

/** Libellé lisible d'un appareil à partir de son user-agent : « Safari · iPhone ». */
export function deviceLabel(ua?: string | null): string {
  const u = ua ?? '';
  const browser =
    /Edg(e|A|iOS)?\//.test(u) ? 'Edge'
    : /OPR\/|Opera/.test(u) ? 'Opera'
    : /SamsungBrowser\//.test(u) ? 'Samsung Internet'
    : /Firefox\/|FxiOS\//.test(u) ? 'Firefox'
    : /Chrome\/|CriOS\/|Chromium\//.test(u) ? 'Chrome'
    : /Safari\//.test(u) && /Version\//.test(u) ? 'Safari'
    : '';
  const os =
    /iPad/.test(u) ? 'iPad'
    : /iPhone|iPod/.test(u) ? 'iPhone'
    : /Android/.test(u) ? 'Android'
    : /Windows/.test(u) ? 'Windows'
    : /CrOS/.test(u) ? 'ChromeOS'
    : /Macintosh|Mac OS X/.test(u) ? 'Mac'
    : /Linux/.test(u) ? 'Linux'
    : '';
  if (!browser && !os) return 'Appareil inconnu';
  return [browser || 'Navigateur', os || 'système inconnu'].join(' · ');
}
