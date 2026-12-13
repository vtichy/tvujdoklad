import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run through npm run verify:mcp.');
const temporary = await mkdtemp(join(tmpdir(), 'tvujdoklad-package-'));
try {
  const source = join(temporary, 'package');
  execFileSync('python3', [
    '-c',
    `
import pathlib, sys, tarfile
with tarfile.open(sys.argv[1]) as archive:
    for item in archive:
        path = pathlib.PurePosixPath(item.name).relative_to('package')
        assert item.isfile() and not path.is_absolute() and '..' not in path.parts
        assert path.parts[0] in {'core', 'mcp', 'docs', 'LICENSE', 'NOTICE', 'package.json', 'npm-shrinkwrap.json'}
        if path.suffix.lower() == '.md':
            assert str(path) == 'docs/mcp.md'
    archive.extractall(sys.argv[2], filter='data')
`,
    resolve('mcp/dist/source.tar.gz'),
    temporary,
  ]);
  for (const args of [
    ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
    ['run', 'build'],
  ])
    execFileSync(process.execPath, [npmCli, ...args], { cwd: source, stdio: 'inherit' });
  assert.deepEqual(
    await readFile(join(source, 'mcp/dist/mcp.mjs')),
    await readFile('mcp/dist/mcp.mjs'),
    'Bundled source must reproduce the distributed executable',
  );
  const [packed] = JSON.parse(
    execFileSync(
      process.execPath,
      [npmCli, 'pack', './mcp/dist', '--pack-destination', temporary, '--json'],
      { encoding: 'utf8' },
    ),
  );
  const files = packed.files.map((item) => item.path);
  for (const required of ['mcp.mjs', 'source.tar.gz', 'LICENSE', 'THIRD_PARTY_NOTICES.txt'])
    assert(files.includes(required), `Missing ${required}`);
  assert(
    files.every(
      (name) =>
        !/(?:^|\/)(?:node_modules|data|test|\.env)(?:\/|$)|\.(?:vault|sqlite|key|log)$/.test(name),
    ),
    'Unexpected private/development file',
  );
  const manifest = JSON.parse(await readFile('mcp/dist/package.json', 'utf8'));
  assert(!manifest.dependencies, 'Distribution must be self-contained');
  execFileSync(
    process.execPath,
    ['--test', '--test-timeout=30000', resolve('mcp/test/server.test.ts')],
    {
      cwd: temporary,
      env: {
        ...process.env,
        npm_config_cache: join(temporary, 'cache'),
        MCP_TEST_LAUNCH: JSON.stringify([
          join(dirname(npmCli), 'npx-cli.js'),
          '--yes',
          '--package',
          join(temporary, packed.filename),
          'tvujdoklad-mcp',
        ]),
      },
      stdio: 'inherit',
    },
  );
  process.stderr.write(
    `Verified ${packed.filename} through npx outside checkout (${files.length} files).\n`,
  );
} finally {
  await rm(temporary, { recursive: true, force: true });
}
