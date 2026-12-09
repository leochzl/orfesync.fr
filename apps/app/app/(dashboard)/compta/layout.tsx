import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Ma compta · OrfèSync' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
    </>
  );
}
