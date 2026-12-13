import { expect, it } from 'vitest';
import { aiRecipient } from './aiRecipient';

it('names the company behind the hosted import', () => {
  expect(aiRecipient('Scaleway')).toContain('Scaleway');
});

it('names the host an own installation sends documents to', () => {
  expect(aiRecipient('ollama.example.cz')).toContain('ollama.example.cz');
});

it('still names a recipient before the provider is known', () => {
  expect(aiRecipient('')).not.toBe('');
});
