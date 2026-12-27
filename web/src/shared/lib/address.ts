import { euCountryCode } from '@tvujdoklad/core/country';

/** A contact's postcode: the Czech and Slovak spacing applies only to addresses there. */
export function formatContactZip(zip: string | undefined, country: string | undefined): string {
  const czechFormat = !country?.trim() || ['CZ', 'SK'].includes(euCountryCode(country) ?? '');
  return czechFormat ? formatCzechZip(zip) : (zip ?? '').trim();
}

export function formatCzechZip(value: string | undefined): string {
  const raw = (value ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 5) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return raw.replace(/\s+/g, ' ');
}

function formatStreetWithHouseNumber(
  street: string | undefined,
  houseNumber: string | undefined,
): string {
  return [street, houseNumber]
    .map((part) => (part ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}

function formatCzechHouseNumber(
  houseNumber: string | undefined,
  orientationNumber: string | undefined,
): string {
  const house = (houseNumber ?? '').replace(/\s+/g, ' ').trim();
  const orientation = (orientationNumber ?? '').replace(/\s+/g, ' ').trim();
  if (house && orientation) return `${house}/${orientation}`;
  return house || orientation;
}

export function formatStreetWithCzechHouseNumber(
  street: string | undefined,
  houseNumber: string | undefined,
  orientationNumber: string | undefined,
): string {
  return formatStreetWithHouseNumber(
    street,
    formatCzechHouseNumber(houseNumber, orientationNumber),
  );
}
