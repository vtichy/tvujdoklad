import { afterEach, expect, it } from 'vitest';
import { clearCheckoutDraft, saveCheckoutDraft, savedCheckoutOrderId } from './checkout-draft';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it('resumes the pending order of the same account after the payment provider returns', () => {
  saveCheckoutDraft({ accountId: 'a1', plan: 'annual', orderId: 'o1' });

  expect(savedCheckoutOrderId('a1')).toBe('o1');
  expect(sessionStorage.getItem('tvujdoklad.screen')).toBe('data');
});

it('ignores an order saved by another account', () => {
  saveCheckoutDraft({ accountId: 'a1', plan: 'monthly', orderId: 'o1' });

  expect(savedCheckoutOrderId('a2')).toBeNull();
});

it('forgets the order once it is cleared', () => {
  saveCheckoutDraft({ accountId: 'a1', plan: 'monthly', orderId: 'o1' });

  clearCheckoutDraft();

  expect(savedCheckoutOrderId('a1')).toBeNull();
});

it('treats an unreadable draft as no pending order', () => {
  localStorage.setItem('tvujdoklad.cloud-setup', '{broken');

  expect(savedCheckoutOrderId('a1')).toBeNull();
});
