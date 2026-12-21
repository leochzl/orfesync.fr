import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Réglages du site · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
