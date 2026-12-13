import { afterEach, expect, it } from 'vitest';
import {
  rememberCloudReturn,
  rememberedScreen,
  rememberScreen,
  restoreScreenAfterCloud,
} from './rememberedScreen';

afterEach(() => sessionStorage.clear());

it('returns to the last screen after a reload', () => {
  rememberScreen('contacts');

  expect(rememberedScreen()).toBe('contacts');
});

it('returns to the screen the cloud dialog was opened from', () => {
  rememberScreen('data');
  rememberCloudReturn('received');

  restoreScreenAfterCloud(undefined);

  expect(rememberedScreen()).toBe('received');
});

it('prefers the screen of a recovered editor after the cloud dialog', () => {
  rememberCloudReturn('received');

  restoreScreenAfterCloud('contacts');

  expect(rememberedScreen()).toBe('contacts');
});

it('opens issued invoices after the cloud dialog when no screen was remembered', () => {
  restoreScreenAfterCloud(null);

  expect(rememberedScreen()).toBe('issued');
});

it('forgets the cloud return screen once it was used', () => {
  rememberCloudReturn('received');
  restoreScreenAfterCloud(undefined);
  rememberScreen('data');

  restoreScreenAfterCloud(undefined);

  expect(rememberedScreen()).toBe('data');
});
