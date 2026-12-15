import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CzechDateInput } from './CzechDateInput';

// jsdom has no date picker; the field offers its calendar wherever the browser has one.
const showPicker = vi.hoisted(() => {
  const open = vi.fn();
  Object.defineProperty(HTMLInputElement.prototype, 'showPicker', {
    configurable: true,
    value: open,
  });
  return open;
});

afterEach(() => {
  cleanup();
  showPicker.mockClear();
});

function Editor({ initial = '2026-09-30' }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CzechDateInput value={value} onChange={setValue} />
      <output data-testid="stored">{value}</output>
    </>
  );
}

function input() {
  return screen.getByRole('textbox') as HTMLInputElement;
}
function type(text: string) {
  fireEvent.change(input(), { target: { value: text } });
}

describe('CzechDateInput', () => {
  it('keeps partial text, separators and caret unchanged while editing', () => {
    render(<Editor />);
    for (const text of ['3', '3.', '3.1', '3.1.', '3.1.2026']) {
      type(text);
      expect(input().value).toBe(text);
    }
    fireEvent.change(input(), {
      target: { value: '13.1.2026', selectionStart: 1, selectionEnd: 1 },
    });
    expect(input().selectionStart).toBe(1);
    expect(screen.getByTestId('stored').textContent).toBe('2026-01-13');
    fireEvent.blur(input());
    expect(input().value).toBe('13.01.2026');
  });

  it('allows deleting a separator without putting it back', () => {
    render(<Editor />);
    type('30.092026');
    expect(input().value).toBe('30.092026');
  });

  it.each(['1. 2. 2026', '1/2/2026', '1-2-2026', '01022026', '2026-02-01'])(
    'accepts %s and formats only on blur',
    (text) => {
      render(<Editor />);
      type(text);
      expect(input().value).toBe(text);
      expect(screen.getByTestId('stored').textContent).toBe('2026-02-01');
      fireEvent.blur(input());
      expect(input().value).toBe('01.02.2026');
    },
  );

  it('preserves invalid input and replaces the previous draft value', () => {
    render(<Editor />);
    type('31.2.2026');
    fireEvent.blur(input());
    expect(input().value).toBe('31.2.2026');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('platné datum');
    expect(screen.getByTestId('stored').textContent).toBe('31.2.2026');
    type('28.2.2026');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('stored').textContent).toBe('2026-02-28');
  });

  it('supports clearing and normalizes even when the date is unchanged', () => {
    render(<Editor />);
    type('30.9.2026');
    fireEvent.blur(input());
    expect(input().value).toBe('30.09.2026');
    type('');
    fireEvent.blur(input());
    expect(input().value).toBe('');
    expect(screen.getByTestId('stored').textContent).toBe('');
  });

  it('reflects an external change of date', () => {
    const onChange = () => {};
    const { rerender } = render(<CzechDateInput value="2026-09-30" onChange={onChange} />);
    type('invalid');
    fireEvent.blur(input());
    rerender(<CzechDateInput value="2026-10-01" onChange={onChange} />);
    expect(input().value).toBe('01.10.2026');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('CzechDateInput with nullable API dates', () => {
  it.each([null, undefined, ''])('renders missing date %s as an empty editable field', (value) => {
    const onChange = vi.fn();
    render(<CzechDateInput value={value} onChange={onChange} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input.value).toBe('');
    fireEvent.blur(input);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '30.9.2026' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-09-30');
    fireEvent.blur(input);
    expect(input.value).toBe('30.09.2026');
  });

  it('clears the field when switching to an invoice without a due date', () => {
    const onChange = vi.fn();
    const { rerender } = render(<CzechDateInput value="2026-09-30" onChange={onChange} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input.value).toBe('30.09.2026');
    rerender(<CzechDateInput value={null} onChange={onChange} />);
    expect(input.value).toBe('');
    fireEvent.blur(input);
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(<CzechDateInput value="2026-10-01" onChange={onChange} />);
    expect(input.value).toBe('01.10.2026');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('preserves invalid input for validation', () => {
    const onChange = vi.fn();
    render(<CzechDateInput value={null} onChange={onChange} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '31.2.2026' } });
    fireEvent.blur(input);
    expect(input.value).toBe('31.2.2026');
    expect(onChange).toHaveBeenLastCalledWith('31.2.2026');
    expect(screen.queryByRole('alert')).not.toBeNull();
  });
});

describe('CzechDateInput calendar', () => {
  const calendarInput = () => document.querySelector('input[type="date"]') as HTMLInputElement;

  it('opens the calendar from the button and from Alt+ArrowDown', () => {
    render(<Editor />);
    fireEvent.click(screen.getByRole('button', { name: 'Vybrat datum v kalendáři' }));
    fireEvent.keyDown(input(), { key: 'ArrowDown', altKey: true });
    expect(showPicker).toHaveBeenCalledTimes(2);
  });

  it('starts the calendar at the typed date', () => {
    render(<Editor />);
    type('5.1.2027');
    expect(calendarInput().value).toBe('2027-01-05');
  });

  it('writes the picked date into the field in Czech format', () => {
    render(<Editor />);
    fireEvent.change(calendarInput(), { target: { value: '2026-12-24' } });
    expect(input().value).toBe('24.12.2026');
    expect(screen.getByTestId('stored').textContent).toBe('2026-12-24');
  });
});
