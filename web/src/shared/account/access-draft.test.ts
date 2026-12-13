import { afterEach, expect, it } from 'vitest';
import { clearAccessDraft, loadAccessDraft, saveAccessDraft } from './access-draft';

afterEach(() => sessionStorage.clear());

it('restores the account form after a reload in the same tab', () => {
  saveAccessDraft({ email: 'owner@example.test', mode: 'verify', resendAt: 1000 });

  expect(loadAccessDraft()).toEqual({
    email: 'owner@example.test',
    mode: 'verify',
    resendAt: 1000,
  });
});

it('starts an empty form once the draft is cleared', () => {
  saveAccessDraft({ email: 'owner@example.test', mode: 'verify', resendAt: 1000 });

  clearAccessDraft();

  expect(loadAccessDraft()).toEqual({});
});

it('starts an empty form when the saved draft is unreadable', () => {
  sessionStorage.setItem('tvujdoklad.account-access', 'null');

  expect(loadAccessDraft()).toEqual({});
});
