import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NumberInput } from './NumberInput';

afterEach(cleanup);

function Editor({ initial = 1 as number | null, integer = false }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumberInput aria-label="Množství" integer={integer} value={value} onChange={setValue} />
      <output data-testid="stored">{String(value)}</output>
    </>
  );
}

const input = () => screen.getByLabelText('Množství') as HTMLInputElement;
const stored = () => screen.getByTestId('stored').textContent;
const type = (text: string) => fireEvent.change(input(), { target: { value: text } });

describe('NumberInput', () => {
  it('keeps mistyped text and reports it as not a number', () => {
    render(<Editor />);
    type('12a');
    fireEvent.blur(input());
    expect(input().value).toBe('12a');
    expect(stored()).toBe('NaN');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Zadejte číslo');
  });

  it('accepts a decimal comma and shows it with a comma after leaving the field', () => {
    render(<Editor />);
    type('2.5');
    expect(stored()).toBe('2.5');
    fireEvent.blur(input());
    expect(input().value).toBe('2,5');
    type('1,25');
    expect(stored()).toBe('1.25');
  });

  it('leaves an emptied field empty', () => {
    render(<Editor />);
    type('');
    fireEvent.blur(input());
    expect(input().value).toBe('');
    expect(stored()).toBe('null');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('refuses a decimal where a whole number is expected', () => {
    render(<Editor integer />);
    type('1,5');
    fireEvent.blur(input());
    expect(stored()).toBe('NaN');
    expect(screen.getByRole('alert').textContent).toContain('celé číslo');
  });

  it('keeps the typed text while the parent stores a rounded value', () => {
    const { rerender } = render(
      <NumberInput aria-label="Množství" value={1} onChange={() => {}} />,
    );
    input().focus();
    type('100,004');
    rerender(<NumberInput aria-label="Množství" value={100} onChange={() => {}} />);
    expect(input().value).toBe('100,004');
  });

  it('shows a value changed elsewhere', () => {
    const { rerender } = render(
      <NumberInput aria-label="Množství" value={1} onChange={() => {}} />,
    );
    type('abc');
    fireEvent.blur(input());
    rerender(<NumberInput aria-label="Množství" value={3} onChange={() => {}} />);
    expect(input().value).toBe('3');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
