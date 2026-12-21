import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Commandes du site · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
