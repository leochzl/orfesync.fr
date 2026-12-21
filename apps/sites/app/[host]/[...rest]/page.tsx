import { notFound } from 'next/navigation';
import { requireSite } from '@/core/site';
import type { HostParams } from '@/core/page';

/** Toute autre adresse : 404 dans la mise en page du site (et redirection vers le domaine principal d'abord). */
export default async function Rest({ params }: { params: HostParams }) {
  await requireSite((await params).host);
  notFound();
}
