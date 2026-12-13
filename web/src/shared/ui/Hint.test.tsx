import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Hint } from './Hint';

const text = 'Den, kdy jste službu poskytli.';

it('shows the explanation only after its button is pressed', () => {
  render(<Hint label="Co je DUZP">{text}</Hint>);
  expect(screen.queryByText(text)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Co je DUZP' }));
  expect(screen.getByText(text)).toBeTruthy();
});

it('closes the explanation with Escape and returns focus to its button', () => {
  render(<Hint label="Co je DUZP">{text}</Hint>);
  const button = screen.getByRole('button', { name: 'Co je DUZP' });
  fireEvent.click(button);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByText(text)).toBeNull();
  expect(document.activeElement).toBe(button);
});
