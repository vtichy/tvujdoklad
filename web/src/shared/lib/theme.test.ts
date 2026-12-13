import { afterEach, expect, it } from 'vitest';
import { applyTheme, setThemeChoice, themeChoice } from './theme';

afterEach(() => {
  localStorage.clear();
  applyTheme();
});

it('follows the device setting until the owner picks an appearance', () => {
  expect(themeChoice()).toBe('system');
  expect(document.documentElement.dataset.theme).toBeUndefined();
});

it('keeps the picked appearance for the next visit and applies it to the page', () => {
  setThemeChoice('dark');
  expect(themeChoice()).toBe('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('returns to the device setting when the owner chooses it again', () => {
  setThemeChoice('light');
  setThemeChoice('system');
  expect(themeChoice()).toBe('system');
  expect(document.documentElement.dataset.theme).toBeUndefined();
});
