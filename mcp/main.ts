#!/usr/bin/env node
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { VaultSession } from '../core/src/vault.ts';
import { FileStorage } from './storage.ts';
import { createMcpServer, safeCode } from './server.ts';
import { MAX_MESSAGE_BYTES } from './schemas.ts';

async function readPassword(path: string) {
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 1024) throw new Error('INVALID_SECRET_FILE');
    if (
      process.platform !== 'win32' &&
      ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.())
    )
      throw new Error('SECRET_FILE_NOT_PRIVATE');
    const password = (await file.readFile('utf8')).replace(/\r?\n$/, '');
    if (!password || password.length > 256) throw new Error('INVALID_SECRET_FILE');
    return password;
  } finally {
    await file.close();
  }
}
async function main() {
  const { values } = parseArgs({
    options: {
      vault: { type: 'string' },
      'password-file': { type: 'string' },
      write: { type: 'boolean' },
    },
  });
  if (!values.vault || !values['password-file']) throw new Error('INVALID_STARTUP_ARGUMENTS');
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 24 || (major === 24 && minor < 12)) throw new Error('NODE_VERSION_UNSUPPORTED');
  const storage = await FileStorage.acquire(values.vault, Boolean(values.write));
  const session = new VaultSession(storage);
  let server: ReturnType<typeof createMcpServer> | undefined;
  try {
    await session.unlock(await readPassword(values['password-file']));
    server = createMcpServer(session, Boolean(values.write));
    const transport = new StdioServerTransport(process.stdin, process.stdout, {
      maxBufferSize: MAX_MESSAGE_BYTES + 65536,
    });
    const stopped = new Promise<void>((resolve) => {
      transport.onclose = resolve;
      process.stdin.once('end', resolve);
      process.stdin.once('close', resolve);
      process.once('SIGINT', resolve);
      process.once('SIGTERM', resolve);
    });
    await server.connect(transport);
    await stopped;
  } finally {
    session.lock();
    await server?.close().catch(() => {});
    await server?.waitForIdle();
    await storage.close();
  }
}
main().catch((error) => {
  process.stderr.write(`${error?.code === 'ENOENT' ? 'FILE_NOT_FOUND' : safeCode(error)}\n`);
  process.exitCode = 1;
});
