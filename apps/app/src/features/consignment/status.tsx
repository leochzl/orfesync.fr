'use client';
import { STATUS_LABELS, type ConsignmentStatus } from '@orfesync/consignment';
import { StatusPill } from '@/components/metal';

const TONE: Record<ConsignmentStatus, 'neutral' | 'primary' | 'success' | 'warning' | 'danger'> = {
  draft: 'neutral',
  active: 'primary',
  returning: 'warning',
  closed: 'success',
  cancelled: 'neutral',
};

export function ConsignmentStatusPill({ status }: { status: ConsignmentStatus }) {
  return <StatusPill tone={TONE[status]}>{STATUS_LABELS[status]}</StatusPill>;
}

export const ROW_LABEL = { deposit: 'En boutique', sold: 'Vendue', returned: 'Revenue', missing: 'Manquante', draft: 'À remettre' } as const;
export const ROW_TONE = { deposit: 'primary', sold: 'success', returned: 'neutral', missing: 'danger', draft: 'neutral' } as const;
