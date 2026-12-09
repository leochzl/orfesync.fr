import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Nouveau mot de passe · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
