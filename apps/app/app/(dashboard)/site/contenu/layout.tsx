import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Pages & photos du site · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
