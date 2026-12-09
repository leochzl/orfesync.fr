import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Scanner · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
