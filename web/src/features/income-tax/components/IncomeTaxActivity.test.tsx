// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { IncomeTaxActivity } from './IncomeTaxActivity';

afterEach(cleanup);
function Editor({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <IncomeTaxActivity value={value} onChange={setValue} />
      <output aria-label="Uložený kód">{value}</output>
    </>
  );
}

it('finds an activity without diacritics and selects its code from the keyboard', () => {
  render(<Editor />);
  const input = screen.getByRole('combobox', { name: 'Hlavní činnost (CZ-NACE)' });
  fireEvent.change(input, { target: { value: 'programovani 621090' } });
  expect(screen.getByRole('option')).toHaveTextContent('621090');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByLabelText('Uložený kód')).toHaveTextContent('621090');
  expect(input).toHaveValue('621090 · Ostatní počítačové programování');
  expect(input).toHaveAttribute('aria-expanded', 'false');
});

it('invalidates the previous selection while searching and supports an empty result and retry', () => {
  render(<Editor initial="621090" />);
  const input = screen.getByRole('combobox');
  expect(input).toHaveValue('621090 · Ostatní počítačové programování');
  fireEvent.change(input, { target: { value: 'neexistujici-cinnost' } });
  expect(screen.getByLabelText('Uložený kód')).toBeEmptyDOMElement();
  expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Žádná činnost neodpovídá');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByLabelText('Uložený kód')).toBeEmptyDOMElement();
  fireEvent.change(input, { target: { value: '621090' } });
  fireEvent.click(screen.getByRole('option'));
  expect(screen.getByLabelText('Uložený kód')).toHaveTextContent('621090');
});

it('closes results on Escape and blur without selecting an arbitrary match', () => {
  render(<Editor />);
  const input = screen.getByRole('combobox');
  fireEvent.focus(input);
  expect(screen.getAllByRole('option')).toHaveLength(20);
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input).toHaveAttribute('aria-expanded', 'false');
  fireEvent.focus(input);
  fireEvent.blur(input);
  expect(input).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByLabelText('Uložený kód')).toBeEmptyDOMElement();
});
