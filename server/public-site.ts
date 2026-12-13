import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

interface PublicSite {
  /** Responses by path: the public pages and the files written for crawlers. */
  files: Record<string, { type: string; body: string }>;
  /** The page sent with status 404 for any other address. */
  notFound: string;
}

/**
 * The public pages rendered by the client build beside the static files. A server started
 * without that build returns null and sends the bare page shell instead.
 */
export async function renderPublicSite(
  staticRoot: string,
  clientConfig: unknown,
  origin: string,
): Promise<PublicSite | null> {
  const renderer = resolve(staticRoot, '../build/publicSite.js');
  if (!existsSync(renderer)) return null;
  const { publicSite } = await import(pathToFileURL(renderer).href);
  const template = await readFile(resolve(staticRoot, 'index.html'), 'utf8');
  return publicSite(template, clientConfig, origin);
}
