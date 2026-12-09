import type { ReactNode, SVGProps } from 'react';

/**
 * Jeu d'icônes OrfèSync — trait fin (1.25), terminaisons arrondies, grille 24.
 * Mêmes noms que lucide-react pour un remplacement direct.
 */
export type IconProps = SVGProps<SVGSVGElement>;
export type Icon = (p: IconProps) => ReactNode;

const make = (name: string, body: ReactNode): Icon => {
  const C = ({ strokeWidth = 1.25, ...p }: IconProps) => (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      {...p}
    >
      {body}
    </svg>
  );
  C.displayName = name;
  return C;
};

/* ——— Navigation & actions ——— */
export const Check = make('Check', <path d="M5 12.6l4.3 4.1L19 7.2" />);
export const X = make('X', <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />);
export const Minus = make('Minus', <path d="M6 12h12" />);
export const Plus = make('Plus', <path d="M12 5.5v13M5.5 12h13" />);
export const ArrowUpRight = make('ArrowUpRight', <path d="M7.5 16.5l9-9M9.5 7.5h7v7" />);
export const ArrowRight = make('ArrowRight', <path d="M5 12h14M13.5 6.5L19 12l-5.5 5.5" />);
export const ArrowLeft = make('ArrowLeft', <path d="M19 12H5M10.5 6.5L5 12l5.5 5.5" />);
export const ChevronDown = make('ChevronDown', <path d="M7 10l5 5 5-5" />);
export const Menu = make('Menu', <path d="M4.5 9h15M4.5 15h15" />);
export const Search = make('Search', <><circle cx="11" cy="11" r="6" /><path d="M15.5 15.5L19.5 19.5" /></>);
export const Loader2 = make('Loader2', <path d="M20.5 12A8.5 8.5 0 1 1 12 3.5" />);

/* ——— Sécurité & données ——— */
export const Lock = make('Lock', <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.4v2" /></>);
export const KeyRound = make('KeyRound', <><circle cx="8.5" cy="15.5" r="4" /><path d="M11.4 12.6l8.1-8.1M16.5 7.5l2.2 2.2M14.3 9.7l1.6 1.6" /></>);
export const ShieldCheck = make('ShieldCheck', <><path d="M12 3.5l7 2.7v5.3c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.2z" /><path d="M9 12.1l2.1 2.1 3.9-3.9" /></>);
export const EyeOff = make('EyeOff', <><path d="M3.5 12s3-6 8.5-6c1.5 0 2.8.4 3.9 1M20.5 12s-3 6-8.5 6c-1.5 0-2.8-.4-3.9-1" /><path d="M4.5 4.5l15 15" /></>);
export const Laptop = make('Laptop', <><rect x="4.5" y="5.5" width="15" height="10" rx="1.6" /><path d="M2.5 18.5h19" /></>);
export const Usb = make('Usb', <><path d="M8.5 10h7v8.5a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z" /><path d="M10 10V4.5h4V10M11.3 6.8v.4M12.7 6.8v.4" /></>);
export const HardDrive = make('HardDrive', <><rect x="3.5" y="13" width="17" height="6.5" rx="2" /><path d="M5.6 13l2.1-7a1.6 1.6 0 0 1 1.5-1.2h5.6a1.6 1.6 0 0 1 1.5 1.2l2.1 7M16.5 16.25h.01" /></>);
export const Cloud = make('Cloud', <path d="M7.2 18.5h9.6a3.9 3.9 0 0 0 .7-7.75 5.5 5.5 0 0 0-10.6.9A3.45 3.45 0 0 0 7.2 18.5z" />);
export const Folder = make('Folder', <path d="M3.5 7.5a2 2 0 0 1 2-2h3.8l2 2h7.2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />);
export const Server = make('Server', <><rect x="4.5" y="4.5" width="15" height="6.5" rx="1.6" /><rect x="4.5" y="13" width="15" height="6.5" rx="1.6" /><path d="M8 7.75h.01M8 16.25h.01" /></>);
export const WifiOff = make('WifiOff', <><path d="M5 9.6a10 10 0 0 1 3.2-1.9M19 9.6a10 10 0 0 0-6.4-2.5M8.2 13a5.5 5.5 0 0 1 5.4-.9M12 17h.01" /><path d="M4.5 4.5l15 15" /></>);

/* ——— Agenda, documents ——— */
const cal = <><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>;
export const CalendarCheck2 = make('CalendarCheck2', <>{cal}<path d="M9.6 14.9l1.7 1.6 3.1-3.2" /></>);
export const CalendarX2 = make('CalendarX2', <>{cal}<path d="M10.2 13.2l3.6 3.6M13.8 13.2l-3.6 3.6" /></>);
export const CalendarPlus = make('CalendarPlus', <>{cal}<path d="M12 12.6v4.8M9.6 15h4.8" /></>);
export const ClipboardList = make('ClipboardList', <><rect x="5.5" y="5" width="13" height="15.5" rx="2.5" /><path d="M9.5 3.5h5v3h-5zM9 11h6M9 14.5h6M9 18h3" /></>);
export const FileText = make('FileText', <><path d="M14 3.5H8A2.5 2.5 0 0 0 5.5 6v12A2.5 2.5 0 0 0 8 20.5h8a2.5 2.5 0 0 0 2.5-2.5V8z" /><path d="M14 3.5V8h4.5M9 12.5h6M9 16h4" /></>);
export const Receipt = make('Receipt', <><path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z" /><path d="M9 8.5h6M9 12h6M9 15.5h3" /></>);
export const Coins = make('Coins', <><ellipse cx="9.5" cy="7" rx="5.5" ry="2.5" /><path d="M4 7v4c0 1.4 2.5 2.5 5.5 2.5M4 11v4c0 1.4 2.5 2.5 5.5 2.5" /><ellipse cx="15" cy="13" rx="5" ry="2.3" /><path d="M10 13v4.2c0 1.3 2.2 2.3 5 2.3s5-1 5-2.3V13" /></>);
export const Hourglass = make('Hourglass', <path d="M7 3.5h10M7 20.5h10M8.5 3.5v2.7c0 1.7 3.5 3.8 3.5 5.8s-3.5 4.1-3.5 5.8v2.7M15.5 3.5v2.7c0 1.7-3.5 3.8-3.5 5.8s3.5 4.1 3.5 5.8v2.7" />);
export const Puzzle = make('Puzzle', <><rect x="4.5" y="4.5" width="15" height="15" rx="3.5" /><path d="M9 9h.01M15 15h.01M12 12h.01M15 9h.01M9 15h.01" strokeWidth={2} /></>);
export const Network = make('Network', <><circle cx="12" cy="5.5" r="2" /><circle cx="5.5" cy="18" r="2" /><circle cx="18.5" cy="18" r="2" /><path d="M11 7.3l-4.5 8.9M13 7.3l4.5 8.9M7.5 18h9" /></>);
export const Globe = make('Globe', <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5S9.7 5.9 12 3.5z" /></>);
export const Sparkles = make('Sparkles', <><path d="M11 5l1.5 4.4a2 2 0 0 0 1.2 1.2L18 12l-4.3 1.4a2 2 0 0 0-1.2 1.2L11 19l-1.5-4.4a2 2 0 0 0-1.2-1.2L4 12l4.3-1.4a2 2 0 0 0 1.2-1.2z" /><path d="M18.5 3.5v3M17 5h3" /></>);
export const Zap = make('Zap', <path d="M13 3.5L5.5 13.5H12l-1 7 7.5-10H12z" />);
export const Rabbit = make('Rabbit', <><circle cx="12" cy="12" r="7.5" /><path d="M6.7 17.3L17.3 6.7" /></>);
export const Phone = make('Phone', <path d="M6.6 4.5h2.6l1.4 3.6-1.9 1.3a10.6 10.6 0 0 0 5.9 5.9l1.3-1.9 3.6 1.4v2.6a1.6 1.6 0 0 1-1.7 1.6C11.1 18.5 5.5 12.9 5 6.2a1.6 1.6 0 0 1 1.6-1.7z" />);
export const Mail = make('Mail', <><rect x="3.5" y="6" width="17" height="12" rx="2" /><path d="M4 7l8 6 8-6" /></>);
export const MapPin = make('MapPin', <><path d="M12 20.5s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z" /><circle cx="12" cy="9.5" r="2.3" /></>);
export const LifeBuoy = make('LifeBuoy', <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="M6 6l3.5 3.5M14.5 14.5L18 18M18 6l-3.5 3.5M9.5 14.5L6 18" /></>);
export const Clock = make('Clock', <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const Waveform = make('Waveform', <path d="M4 12h1.5M7.5 9v6M10.5 6v12M13.5 8.5v7M16.5 10.5v3M19.5 12H20" />);
