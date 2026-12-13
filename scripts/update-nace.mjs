import { writeFile } from 'node:fs/promises';
import { XMLParser } from 'fast-xml-parser';

const source = 'https://mojedane.gov.cz/dpr/epo_ciselnik?C=okec';
const response = await fetch(source, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`NACE catalog HTTP ${response.status}`);
const catalog = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseAttributeValue: false,
}).parse(await response.text()).Ciselnik;
if (
  !catalog ||
  catalog.Nazev !== 'okec' ||
  !Array.isArray(catalog.Veta) ||
  catalog.Veta.length < 500
)
  throw new Error('Invalid NACE catalog response');
const fetchedAt = new Date().toISOString().slice(0, 10);
// EPO uses the current catalog, including for earlier tax periods.
const activities = catalog.Veta.map((row) => {
  if (
    !/^\d{5,6}$/.test(row.c_nace) ||
    !row.naz_nace ||
    !/^\d{4}-\d{2}-\d{2}$/.test(row.d_pocpl) ||
    (row.d_ukopl && !/^\d{4}-\d{2}-\d{2}$/.test(row.d_ukopl))
  )
    throw new Error('Invalid NACE catalog row');
  return { code: row.c_nace, name: row.naz_nace, from: row.d_pocpl, to: row.d_ukopl || null };
})
  .filter((row) => row.from <= fetchedAt && (row.to === null || row.to >= fetchedAt))
  .map(({ code, name }) => ({ code, name }))
  .sort((a, b) => a.code.localeCompare(b.code));
await writeFile(
  new URL('../core/src/nace-catalog.json', import.meta.url),
  JSON.stringify(
    {
      source,
      fetchedAt,
      version: catalog.Verze,
      activities,
    },
    null,
    2,
  ) + '\n',
);
console.log(`Saved ${activities.length} official NACE entries.`);
