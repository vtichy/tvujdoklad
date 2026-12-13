import type { InvoiceDesign } from '@tvujdoklad/core/types';

export const invoiceDesigns = [
  {
    id: 'classic',
    name: 'Klasická',
    description: 'Tradiční tabulka a jemné rámečky.',
    accent: '#333333',
    tint: '#f0f0f0',
  },
  {
    id: 'minimal',
    name: 'Minimalistická',
    description: 'Čisté řádky bez rámečků, více prostoru.',
    accent: '#262626',
    tint: '#ffffff',
  },
  {
    id: 'modern',
    name: 'Moderní',
    description: 'Modrá hlavička, platba pod položkami.',
    accent: '#194b78',
    tint: '#edf3f8',
  },
  {
    id: 'elegant',
    name: 'Elegantní',
    description: 'Vínový akcent a titul na střed.',
    accent: '#753b4b',
    tint: '#f7eff1',
  },
  {
    id: 'compact',
    name: 'Přehledná',
    description: 'Úsporné řádky pro delší faktury.',
    accent: '#285b49',
    tint: '#edf4f0',
  },
  {
    id: 'bold',
    name: 'Výrazná',
    description: 'Velké číslo dokladu a tmavá hlavička.',
    accent: '#252e40',
    tint: '#edf0f6',
  },
] as const satisfies readonly {
  id: InvoiceDesign;
  name: string;
  description: string;
  accent: string;
  tint: string;
}[];

export function invoiceDesign(id: InvoiceDesign | undefined) {
  return invoiceDesigns.find((design) => design.id === id) ?? invoiceDesigns[0];
}

/** Neutral greys of the design previews in the profile: placeholder text and table rules. */
export const invoicePreviewInk = { text: '#7a7a7a', rule: '#b2b2b2' };
