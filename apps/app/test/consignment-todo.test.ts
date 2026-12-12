import { describe, expect, it } from 'vitest';
import { consignmentTodo } from '../src/lib/domain/consignments';

const base = { status: 'active' as const, portalPublished: true, settlementInvoiceId: undefined as string | undefined, missingIds: [] as string[] };
const st = (daysToDue: number, sold = 0) => ({ daysToDue, sold: Array.from({ length: sold }) });

describe('consignmentTodo', () => {
  it('dépôt en cours, loin de l’échéance, portail envoyé : rien à faire', () => {
    expect(consignmentTodo(base, st(40))).toBeNull();
  });
  it('échu : à récupérer, avant tout le reste', () => {
    expect(consignmentTodo({ ...base, portalPublished: false }, st(-1))?.kind).toBe('overdue');
  });
  it('échéance sous 14 jours : retour à préparer', () => {
    expect(consignmentTodo(base, st(14))?.kind).toBe('due_soon');
    expect(consignmentTodo(base, st(15))).toBeNull();
  });
  it('retour commencé : à terminer', () => {
    expect(consignmentTodo({ ...base, status: 'returning' }, st(-10))?.kind).toBe('returning');
  });
  it('clos avec ventes sans facture : à facturer ; avec facture : rien', () => {
    expect(consignmentTodo({ ...base, status: 'closed' }, st(-5, 2))?.kind).toBe('to_invoice');
    expect(consignmentTodo({ ...base, status: 'closed', settlementInvoiceId: 'inv' }, st(-5, 2))).toBeNull();
    expect(consignmentTodo({ ...base, status: 'closed', settlementInvoiceId: 'inv' }, st(-5, 2), false)?.kind).toBe('to_invoice');
    expect(consignmentTodo({ ...base, status: 'closed', missingIds: ['p'] }, st(-5))?.kind).toBe('to_invoice');
    expect(consignmentTodo({ ...base, status: 'closed' }, st(-5))).toBeNull();
  });
  it('brouillon : à faire signer ; sans portail : à envoyer ; annulé : rien', () => {
    expect(consignmentTodo({ ...base, status: 'draft' }, st(90))?.kind).toBe('draft');
    expect(consignmentTodo({ ...base, portalPublished: false }, st(60))?.kind).toBe('no_portal');
    expect(consignmentTodo({ ...base, status: 'cancelled' }, st(-3, 1))).toBeNull();
  });
});
