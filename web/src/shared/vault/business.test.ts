// @vitest-environment node
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { vaultSession } from './session';
import { saveProfile, storeAttachment } from '@tvujdoklad/core/operations';
import { calculateVat } from '@tvujdoklad/core/vat';
import { createCreditNoteDraft } from '@tvujdoklad/core/invoice-draft';

import { emptyLedger } from '@tvujdoklad/core/model';
import { putContact, putInvoice, postPayment } from '@tvujdoklad/core/ledger';
import type { AppProfile, Contact, LedgerInvoice } from '@tvujdoklad/core/types';
import golden from '../../test-fixtures/local-vat-golden.json';

const password = 'A long local business test passphrase!';
describe('local application boundary', () => {
  it('supports originals, stale edit rejection, partial payments without financial network requests', async () => {
    const network = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Network must not be used.'));
    try {
      await vaultSession.create(password);
      await vaultSession.mutate((data) => saveProfile(data, golden.profile as AppProfile));
      const partner = await vaultSession.mutate((data) =>
        putContact(data, {
          ...golden.ledger.contacts.find((item) => item.dic.startsWith('CZ'))!,
          id: '',
        }),
      );
      const template = {
        ...golden.ledger.invoices.find(
          (item) => item.kind === 'issued' && item.totalWithVat > 1000,
        )!,
        language: 'cs' as const,
        orderNumber: '',
      } as LedgerInvoice;
      const invoice = await vaultSession.mutate((data) =>
        putInvoice(data, {
          ...template,
          id: '',
          partnerId: partner.id,
          number: 'LOCAL-001',
          variableSymbol: '2026001',
        }),
      );
      const file = new File(['%PDF-synthetic-original'], 'client-original.pdf', {
        type: 'application/pdf',
      });
      const attached = await vaultSession.mutate(async (data, files) => {
        return storeAttachment(
          data,
          files,
          { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) },
          invoice.id,
        );
      });
      expect(new TextDecoder().decode(await vaultSession.attachment(attached.id))).toBe(
        '%PDF-synthetic-original',
      );
      const archive = await vaultSession.export();
      expect(new TextDecoder().decode(archive)).not.toContain('client-original');
      const current = await vaultSession.mutate((data) =>
        putInvoice(data, { ...invoice, description: 'New version' }),
      );
      await expect(
        vaultSession.mutate((data) =>
          putInvoice(data, { ...invoice, description: 'Stale version' }),
        ),
      ).rejects.toThrow('STALE_RECORD');
      await vaultSession.mutate((data) =>
        postPayment(data, {
          invoiceId: current.id,
          amount: 500,
          paymentDate: current.issueDate,
        }),
      );
      expect((await vaultSession.read()).payments[0].amount).toBe(500);
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
      vaultSession.lock();
    }
  });
  it('persists exact reversed rounding and refuses over-crediting the original', () => {
    const data = emptyLedger();
    const contact = putContact(data, {
      ...golden.ledger.contacts.find((item) => item.dic.startsWith('CZ'))!,
      id: '',
    } as Contact);
    const original = putInvoice(data, {
      ...golden.ledger.invoices.find((item) => item.kind === 'issued' && item.totalWithVat > 1000)!,
      id: '',
      partnerId: contact.id,
      roundingDifference: 0.02,
    } as unknown as LedgerInvoice);
    const draft = createCreditNoteDraft(original, '', '2026-11-01');
    draft.number = 'CREDIT-001';
    const saved = putInvoice(data, draft);
    expect(saved.totalWithVat).toBe(-original.totalWithVat);
    expect(saved.roundingDifference).toBe(-0.02);
    expect(() => putInvoice(data, { ...draft, number: 'CREDIT-002' })).toThrow(
      'CORRECTION_EXCEEDS_ORIGINAL',
    );
  });
  it('self-assesses foreign EU purchases with the original rate on a correction and refuses unsupported tax regimes', () => {
    const data = emptyLedger();
    data.profile = structuredClone(golden.profile) as AppProfile;
    const invoice = {
      ...golden.ledger.invoices.find((item) => item.vatRegime === 'euService')!,
      currency: 'EUR',
    } as unknown as LedgerInvoice;
    data.invoices = [invoice];
    data.exchangeRates[`EUR:${invoice.taxableDate}`] = '25.125';
    const result = calculateVat(data, { year: 2026, type: 'quarter', quarter: 4 });
    expect(result.includedInvoices[0].outputBase21).toBe(62812.5);
    expect(result.includedInvoices[0].outputVat21).toBe(13190.63);
    const correction = createCreditNoteDraft(invoice, 'correction', '2026-11-01');
    correction.number = 'EU-CREDIT';
    correction.status = 'received';
    data.invoices.push(correction);
    const corrected = calculateVat(data, { year: 2026, type: 'quarter', quarter: 4 });
    expect(corrected.returnOutputVat).toBe(0);
    expect(corrected.returnInputVat).toBe(0);
    data.invoices = [{ ...invoice, vatRegime: 'standard' }];
    expect(() => calculateVat(data, { year: 2026, type: 'quarter', quarter: 4 })).toThrow(
      'FOREIGN_STANDARD_VAT',
    );
  });
});
