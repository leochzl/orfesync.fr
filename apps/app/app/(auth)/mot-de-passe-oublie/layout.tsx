import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Mot de passe oublié · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
