import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Réglages · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
