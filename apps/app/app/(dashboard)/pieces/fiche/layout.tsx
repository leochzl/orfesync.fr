import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Fiche pièce · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
