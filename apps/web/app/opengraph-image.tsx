import { OG_SIZE, ogCard } from '@/og/card';

export const alt = 'OrfèSync — le logiciel d’atelier des créatrices et créateurs de bijoux';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return ogCard({ eyebrow: 'logiciel d’atelier · bijouterie', title: 'Tout votre atelier de bijoux dans une seule app.', footer: 'Matière · fabrication · confiés · livre de police' });
}
