import { readFile, writeFile } from 'node:fs/promises';
import { contentSecurityPolicy } from './csp.mjs';
for (const name of ['nginx-local.conf']) {
  const source = await readFile(name, 'utf8');
  const policy = `map $request_uri $dock_csp {\n  default "${contentSecurityPolicy(false, process.env.VITE_UMAMI_URL)}";\n  ~^/app "${contentSecurityPolicy(true)}";\n}\n`;
  await writeFile(
    `generated-${name}`,
    policy +
      source.replace(
        'server {',
        'server {\n  add_header Content-Security-Policy $dock_csp always;\n  add_header X-Frame-Options DENY always;',
      ),
  );
}
