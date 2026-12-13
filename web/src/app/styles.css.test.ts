// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const source = fileURLToPath(new URL('..', import.meta.url));

async function importedSlices() {
  const stylesheet = await readFile(new URL('./styles.css', import.meta.url), 'utf8');
  return stylesheet
    .split('\n')
    .filter(Boolean)
    .map((line) => line.match(/^@import '\.\/styles\/([a-z-]+)\.css';$/)?.[1] ?? line);
}

async function scriptFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

it('loads every style slice from the application stylesheet', async () => {
  const slices = (await readdir(new URL('./styles', import.meta.url))).map((name) =>
    name.replace(/\.css$/, ''),
  );
  expect((await importedSlices()).sort()).toEqual(slices.sort());
});

it('loads stylesheets only from the application entry point', async () => {
  const importers = [];
  for (const file of await scriptFiles(source)) {
    if (/^\s*import\s+['"][^'"]+\.css['"]/m.test(await readFile(file, 'utf8')))
      importers.push(relative(source, file));
  }
  expect(importers).toEqual(['main.tsx']);
});
