const euCountryCodes = [
  ...['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU'],
  ...['IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'],
];

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/^the\s+/i, '')
    .trim()
    .toLowerCase();

/** Official and other common names that differ from the short Czech and English ones. */
const otherNames: Record<string, string> = {
  EL: 'GR',
  'Česká republika': 'CZ',
  'Czech Republic': 'CZ',
  'Slovenská republika': 'SK',
  'Slovak Republic': 'SK',
  'Spolková republika Německo': 'DE',
  Deutschland: 'DE',
  Österreich: 'AT',
  Polska: 'PL',
  Holandsko: 'NL',
  Nederland: 'NL',
  Holland: 'NL',
};

const codesByName = new Map(
  [
    ...euCountryCodes.map((code) => [code, code]),
    ...['cs', 'en'].flatMap((locale) => {
      const names = new Intl.DisplayNames(locale, { type: 'region' });
      return euCountryCodes.map((code) => [names.of(code) ?? code, code]);
    }),
    ...Object.entries(otherNames),
  ].map(([name, code]) => [normalize(name), code]),
);

/** The EU member state a typed country names, by its code or Czech or English name; else null. */
export const euCountryCode = (country: string): string | null =>
  codesByName.get(normalize(country)) ?? null;
