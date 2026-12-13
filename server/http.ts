import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { reject } from './auth.ts';

export async function body(request: IncomingMessage, limit = 8192): Promise<unknown> {
  if (!request.headers['content-type']?.startsWith('application/json'))
    reject(415, 'INVALID_CONTENT_TYPE', 'Use application/json.');
  const parts: Buffer[] = [];
  let length = 0;
  for await (const part of request) {
    length += part.length;
    if (length > limit) reject(413, 'PAYLOAD_TOO_LARGE', 'Request exceeds the size limit.');
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    reject(400, 'INVALID_JSON', 'Invalid JSON request.');
  }
}
export function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}
/**
 * The address rate limits count against. Behind the operator's reverse proxy every socket belongs
 * to the proxy, so the address it appended to X-Forwarded-For is used instead.
 */
export function clientAddress(request: IncomingMessage, trustProxy: boolean) {
  const forwarded = trustProxy ? String(request.headers['x-forwarded-for'] ?? '') : '';
  return forwarded.split(',').at(-1)?.trim() || request.socket.remoteAddress;
}
export async function serveStatic(
  request: IncomingMessage,
  response: ServerResponse,
  path: string,
  staticRoot: string,
) {
  const requested = resolve(staticRoot, '.' + decodeURIComponent(path));
  if (requested !== staticRoot && !requested.startsWith(staticRoot + sep))
    reject(404, 'NOT_FOUND', 'File not found.');
  let file = requested;
  try {
    if (!(await stat(file)).isFile()) file = resolve(staticRoot, 'index.html');
  } catch {
    if (extname(path)) reject(404, 'NOT_FOUND', 'File not found.');
    file = resolve(staticRoot, 'index.html');
  }
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    // The PDF reader for AI import starts a module worker; browsers refuse it under any other type.
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.txt': 'text/plain',
    '.gz': 'application/gzip',
    '.webmanifest': 'application/manifest+json',
  };
  response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
  response.setHeader(
    'Cache-Control',
    path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  );
  const content = await readFile(file);
  response.end(request.method === 'HEAD' ? undefined : content);
}
