// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { CountrySelect } from './CountrySelect';

afterEach(cleanup);

function Field({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CountrySelect label="Stát" value={value} onChange={setValue} />
      <p data-testid="stored">{value}</p>
    </>
  );
}

function renderField(initial: string) {
  render(<Field initial={initial} />);
  const input = screen.getByRole('combobox', { name: 'Stát' });
  return {
    input,
    stored: () => screen.getByTestId('stored').textContent,
    type: (text: string) => {
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: text } });
    },
  };
}

it('shows the Czech name of a stored code and stores the code of a chosen country', () => {
  const { input, stored, type } = renderField('CZ');
  expect(input).toHaveValue('Česká republika');
  type('spojene st');
  fireEvent.click(screen.getByRole('option', { name: 'Spojené státy' }));
  expect(stored()).toBe('US');
  expect(input).toHaveValue('Spojené státy');
});

it('offers the country of a common abbreviation first, so Enter chooses it', () => {
  const { input, stored, type } = renderField('CZ');
  type('usa');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(stored()).toBe('US');
});

it('takes a typed country on leaving the field and returns from text that names none', () => {
  const { input, stored, type } = renderField('CZ');
  type('Germany');
  fireEvent.blur(input);
  expect(stored()).toBe('DE');
  type('Germny');
  expect(screen.getByRole('status')).toHaveTextContent('Žádná země neodpovídá');
  fireEvent.blur(input);
  expect(stored()).toBe('DE');
  expect(input).toHaveValue('Německo');
});

it('keeps an unknown stored country and asks for a choice from the list', () => {
  const { input, stored } = renderField('Germny');
  expect(input).toHaveValue('Germny');
  expect(input).toBeInvalid();
  expect(screen.getByRole('status')).toHaveTextContent('Zemi „Germny“ neznáme');
  fireEvent.focus(input);
  fireEvent.blur(input);
  expect(stored()).toBe('Germny');
});
