import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiCalculateVat } from '../../../shared/ledger/store';
import { useVatCalculation } from './useVatCalculation';
import type { VatCalculateResponse } from '@tvujdoklad/core/types';

vi.mock('../../../shared/ledger/store', () => ({ apiCalculateVat: vi.fn() }));
const response = (quarter = 3): VatCalculateResponse => ({
  period: { year: 2026, type: 'quarter', quarter },
  returnOutputVat: 21,
  returnInputVat: 0,
  euServicesOutputBase: 0,
  nonEuServicesOutputBase: 0,
  taxDue: 21,
  excessDeduction: 0,
  khRequired: true,
  shvRequired: false,
  includedInvoices: [],
  dphXml: '<Pisemnost/>',
  khXml: '<Pisemnost/>',
  shvXml: '<Pisemnost/>',
});
const initial = {
  period: { year: 2026, type: 'quarter' as const, quarter: 3 },
  ledger: {},
  profile: {},
};
const setup = () =>
  renderHook(({ period, ledger, profile }) => useVatCalculation(period, ledger, profile), {
    initialProps: initial,
  });

describe('VAT export snapshot', () => {
  beforeEach(() => vi.resetAllMocks());

  it('invalidates downloadable XML when period, ledger or profile changes', async () => {
    vi.mocked(apiCalculateVat).mockResolvedValue(response());
    const { result, rerender } = setup();
    await act(async () => result.current.calculate());
    expect((result.current.result?.period as { quarter: number })?.quarter).toBe(3);
    rerender({ ...initial, period: { ...initial.period, quarter: 4 } });
    expect(result.current.result).toBeNull();
    await act(async () => result.current.calculate());
    rerender({ ...initial, period: { ...initial.period, quarter: 4 }, ledger: { changed: true } });
    expect(result.current.result).toBeNull();
    await act(async () => result.current.calculate());
    rerender({
      ...initial,
      period: { ...initial.period, quarter: 4 },
      ledger: { changed: true },
      profile: { changed: true },
    });
    expect(result.current.result).toBeNull();
  });

  it('does not revive an old period when its response arrives late', async () => {
    let resolve!: (value: VatCalculateResponse) => void;
    vi.mocked(apiCalculateVat).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const { result, rerender } = setup();
    act(() => {
      void result.current.calculate();
    });
    rerender({ ...initial, period: { ...initial.period, quarter: 4 } });
    await act(async () => resolve(response(3)));
    expect(result.current.result).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('keeps the newest result when responses arrive out of order', async () => {
    let resolveOld!: (value: VatCalculateResponse) => void;
    vi.mocked(apiCalculateVat)
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolveOld = done;
          }),
      )
      .mockResolvedValueOnce(response(4));
    const { result, rerender } = setup();
    act(() => {
      void result.current.calculate();
    });
    rerender({ ...initial, period: { ...initial.period, quarter: 4 } });
    await act(async () => result.current.calculate());
    await act(async () => resolveOld(response(3)));
    expect((result.current.result?.period as { quarter: number })?.quarter).toBe(4);
  });

  it('removes earlier XML on failure and clears errors after successful retry', async () => {
    vi.mocked(apiCalculateVat)
      .mockResolvedValueOnce(response())
      .mockRejectedValueOnce(new Error('F-42: Chybí DIČ.'))
      .mockResolvedValueOnce(response());
    const { result } = setup();
    await act(async () => result.current.calculate());
    await act(async () => result.current.calculate());
    expect(result.current.result).toBeNull();
    expect(result.current.errors).toEqual(['F-42: Chybí DIČ.']);
    await act(async () => result.current.calculate());
    expect(result.current.errors).toEqual([]);
  });
});
