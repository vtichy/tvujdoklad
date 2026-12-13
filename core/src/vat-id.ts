// EU VAT ID formats from Czech Financial Administration Form 25 5525 instructions v7 (2026).
const euVatPatterns: Record<string, RegExp> = {
  AT: /^U\d{8}$/,
  BE: /^\d{10}$/,
  BG: /^\d{9,10}$/,
  CY: /^\d{8}[A-Z]$/,
  DE: /^\d{9}$/,
  DK: /^\d{8}$/,
  EE: /^\d{9}$/,
  EL: /^\d{9}$/,
  ES: /^(?:[A-Z]\d{8}|\d{8}[A-Z]|[A-Z]\d{7}[A-Z])$/,
  FI: /^\d{8}$/,
  FR: /^[0-9A-HJ-NP-Z]{2}\d{9}$/,
  HR: /^\d{11}$/,
  HU: /^\d{8}$/,
  IE: /^(?:\d{7}[A-Z]|\d[A-Z]\d{5}[A-Z]|\d{7}[A-Z]{2})$/,
  IT: /^\d{11}$/,
  LT: /^(?:\d{9}|\d{12})$/,
  LU: /^\d{8}$/,
  LV: /^\d{11}$/,
  MT: /^\d{8}$/,
  NL: /^(?:\d{9}B(?:0[1-9]|[1-9]\d)|[0-9A-Z+*]{10}(?:0[2-9]|[1-8]\d|9[0-8]))$/,
  PL: /^\d{10}$/,
  PT: /^\d{9}$/,
  RO: /^\d{2,10}$/,
  SE: /^\d{12}$/,
  SI: /^\d{8}$/,
  SK: /^\d{10}$/,
};

const northernIrelandVatPattern = /^(?:\d{9}|\d{12}|GD\d{3}|HA\d{3})$/;

/** Structural check for a Czech VAT ID (CZ followed by 8–10 non-zero digits). */
export function isValidCzechVatId(value: string): boolean {
  return /^CZ[0-9]{8,10}$/.test(value) && !/^CZ0+$/.test(value);
}

/**
 * Structural check for a VAT ID of another EU member state.
 * Northern Ireland (XI) applies only to intra-EU goods acquisitions, never services.
 */
export function isValidEuVatId(value: string, allowNorthernIreland = false): boolean {
  if (value.length < 4) return false;
  const prefix = value.slice(0, 2);
  const body = value.slice(2);
  if (prefix === 'XI') return allowNorthernIreland && northernIrelandVatPattern.test(body);
  return euVatPatterns[prefix]?.test(body) ?? false;
}

/**
 * Structural check for a contact's VAT ID when entered.
 * Empty values and non-EU tax IDs are allowed; Czech (CZ) and EU/XI prefixes must match their format.
 */
export function isValidContactVatId(value: string): boolean {
  const normalized = value.trim().toUpperCase();
  if (!normalized) return true;
  if (normalized.startsWith('CZ')) return isValidCzechVatId(normalized);
  const prefix = normalized.slice(0, 2);
  if (prefix === 'XI' || Object.hasOwn(euVatPatterns, prefix))
    return isValidEuVatId(normalized, true);
  return true;
}

/** Remove characters forbidden in XML 1.0 documents (control bytes other than tab/LF/CR, FFFE/FFFF). */
export function stripXmlControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (
      (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ||
      code === 0xfffe ||
      code === 0xffff
    )
      continue;
    out += value[i];
  }
  return out;
}
