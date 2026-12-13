import { build } from 'esbuild';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
const root = fileURLToPath(new URL('../', import.meta.url));
const destination = new URL('./dist/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');
const npm = (cwd, ...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd,
    encoding: 'utf8',
  });
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
const result = await build({
  absWorkingDir: root,
  entryPoints: ['mcp/main.ts'],
  outfile: fileURLToPath(new URL('mcp.mjs', destination)),
  bundle: true,
  metafile: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  banner: {
    js: "import { createRequire as createMcpRequire } from 'node:module'; const require = createMcpRequire(import.meta.url);",
  },
  legalComments: 'eof',
});
const assets = [
  ['../LICENSE', 'LICENSE'],
  ['../NOTICE', 'NOTICE'],
  ['../docs/mcp.md', 'README.md'],
];
for (const [source, name] of assets)
  await cp(new URL(source, import.meta.url), new URL(name, destination));
await writeJson(new URL('package.json', destination), {
  ...manifest,
  bin: { 'tvujdoklad-mcp': 'mcp.mjs' },
  private: undefined,
  scripts: undefined,
  dependencies: undefined,
  devDependencies: undefined,
  files: ['mcp.mjs', ...assets.map(([, name]) => name), 'THIRD_PARTY_NOTICES.txt', 'source.tar.gz'],
});
// Only dependencies actually included in this executable need bundled notices.
const dependencies = new Set(
  Object.keys(result.metafile.inputs)
    .map((path) => path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1])
    .filter(Boolean),
);
const notices = ['Tvůj Doklad MCP — bundled dependency licenses'];
for (const path of [...dependencies].sort()) {
  const directory = join(root, path);
  const manifest = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
  const licenses = (await readdir(directory))
    .filter((name) => /^(license|licence|copying|notice)(\.|$)/i.test(name))
    .sort();
  notices.push(`\n---\n${manifest.name} ${manifest.version} (${manifest.license})`);
  if (!licenses.length) {
    if (manifest.name !== '@nodable/entities' || manifest.version !== '3.1.0')
      throw new Error(`Missing dependency license: ${manifest.name} ${manifest.version}`);
    notices.push(
      await readFile(new URL('./licenses/nodable-entities.txt', import.meta.url), 'utf8'),
    );
  }
  for (const name of licenses) notices.push(await readFile(join(directory, name), 'utf8'));
}
await writeFile(new URL('THIRD_PARTY_NOTICES.txt', destination), notices.join('\n'));
const staging = await mkdtemp(join(tmpdir(), 'tvujdoklad-mcp-source-'));
try {
  const files = new Set([
    'LICENSE',
    'NOTICE',
    'docs/mcp.md',
    'core/package.json',
    'core/src/types.ts',
    'mcp/package.json',
    'mcp/build.mjs',
    'mcp/licenses/nodable-entities.txt',
    ...Object.keys(result.metafile.inputs).filter((path) => /^(core|mcp)\//.test(path)),
  ]);
  for (const path of files) {
    if (!(await lstat(join(root, path))).isFile()) throw new Error(`Invalid source file: ${path}`);
    await mkdir(dirname(join(staging, path)), { recursive: true });
    await cp(join(root, path), join(staging, path));
  }
  const core = JSON.parse(await readFile(join(root, 'core/package.json'), 'utf8'));
  const source = {
    name: 'tvujdoklad-mcp-source',
    version: manifest.version,
    private: true,
    type: 'module',
    workspaces: ['core'],
    scripts: { build: 'node mcp/build.mjs' },
    dependencies: { ...core.dependencies, ...manifest.dependencies },
    devDependencies: manifest.devDependencies,
    files: [...files, 'npm-shrinkwrap.json'],
  };
  await writeJson(join(staging, 'package.json'), source);
  const lockfile = existsSync(join(root, 'npm-shrinkwrap.json'))
    ? 'npm-shrinkwrap.json'
    : 'package-lock.json';
  await cp(join(root, lockfile), join(staging, 'npm-shrinkwrap.json'));
  npm(
    staging,
    'install',
    '--package-lock-only',
    '--ignore-scripts',
    '--offline',
    '--no-audit',
    '--no-fund',
  );
  // npm 11 lists packed packages in an array, newer npm keys them by name.
  const [packed] = Object.values(JSON.parse(npm(staging, 'pack', '--ignore-scripts', '--json')));
  await cp(join(staging, packed.filename), new URL('source.tar.gz', destination));
} finally {
  await rm(staging, { recursive: true, force: true });
}
process.stderr.write(
  'Built mcp/dist: stdio MCP + core, corresponding source and licenses. Not published.\n',
);
