import { describe, expect, it } from 'vitest';
import {
  initialScreen,
  leaveWarning,
  recoveredScreen,
  visibleNavigation,
} from './workspaceScreens';

const nothingUnsaved = { incomeTax: false, invoice: false, contact: false, payment: false };

describe('workspace screens', () => {
  it('opens the remembered screen', () => {
    expect(initialScreen('', 'payments')).toBe('payments');
  });

  it('opens the overview when nothing valid is remembered', () => {
    expect(initialScreen('', null)).toBe('overview');
    expect(initialScreen('', 'unknown')).toBe('overview');
  });

  it('opens the data screen after a cloud or checkout return', () => {
    expect(initialScreen('?cloud=1', 'payments')).toBe('data');
    expect(initialScreen('?checkout=done', 'payments')).toBe('data');
  });

  it('returns a recovered editor to its screen', () => {
    expect(recoveredScreen('', 'contacts')).toBe('contacts');
    expect(recoveredScreen('', 'issuer')).toBeNull();
  });

  it('keeps the data screen after a cloud return instead of the recovered screen', () => {
    expect(recoveredScreen('?cloud=1', 'contacts')).toBeNull();
    expect(recoveredScreen('?checkout=1', 'contacts')).toBeNull();
  });

  it('hides VAT and received documents from a non-payer', () => {
    const screens = visibleNavigation(false).map(([key]) => key);
    expect(screens).not.toContain('vat');
    expect(screens).not.toContain('received');
    expect(screens).not.toContain('receipts');
    expect(screens).toContain('issued');
    expect(visibleNavigation(true)).toHaveLength(11);
  });

  it('asks before leaving a screen with unsaved work', () => {
    expect(leaveWarning('incomeTax', { ...nothingUnsaved, incomeTax: true })).toBe(
      'Přiznání má neuložené změny. Zahodit je a přejít jinam?',
    );
    expect(leaveWarning('receipts', { ...nothingUnsaved, invoice: true })).toBe(
      'Máte neuložené změny dokladu. Opravdu přejít na jinou sekci?',
    );
    expect(leaveWarning('contacts', { ...nothingUnsaved, contact: true })).toBe(
      'Máte neuložené změny kontaktu. Opravdu přejít na jinou sekci?',
    );
    expect(leaveWarning('payments', { ...nothingUnsaved, payment: true })).toBe(
      'Máte neuložený koncept úhrady. Opravdu přejít na jinou sekci?',
    );
  });

  it('leaves without asking when the current screen has no unsaved work', () => {
    expect(leaveWarning('contacts', { ...nothingUnsaved, invoice: true })).toBeNull();
    expect(
      leaveWarning('overview', { incomeTax: true, invoice: true, contact: true, payment: true }),
    ).toBeNull();
  });
});
