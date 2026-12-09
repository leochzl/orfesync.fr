import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Aide & contact · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
