import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { running } from './runtime.ts';

const hosted = {
  selfHosted: false,
  operatorName: 'Synthetic Operator',
  operatorIco: '12345678',
  operatorAddress: 'Synthetic Street 1, Praha',
  contactEmail: 'support@example.test',
  monthlyPriceCzk: 59,
  annualPriceCzk: 499,
  vatRate: 21,
};

test('a reader without JavaScript receives the landing page with prices and the operator', async () => {
  const runtime = await running(hosted);
  try {
    const response = await fetch(runtime.origin + '/');
    const page = await response.text();

    assert.equal(response.status, 200);
    assert.match(page, /<h1>Faktury, DPH a\u00a0daň z\u00a0příjmů\./);
    assert.match(page, /603,79/);
    assert.match(page, /Synthetic Operator/);
    assert.match(page, /support@example.test/);
    assert.match(page, /"@type":"Organization"/);
    assert.match(
      page,
      /"sameAs":\["https:\/\/github\.com\/vtichy\/tvujdoklad","https:\/\/www\.youtube\.com\/@tvujdoklad"\]/,
    );
    assert.match(page, new RegExp(`<link rel="canonical" href="${runtime.origin}/" />`));
  } finally {
    await runtime.close();
  }
});

test('the help page carries every procedure in its markup', async () => {
  const runtime = await running(hosted);
  try {
    const page = await (await fetch(runtime.origin + '/docs')).text();

    assert.match(page, /<title>Nápověda · Tvůj Doklad<\/title>/);
    assert.match(page, /Stažený soubor uložte mimo zařízení/);
  } finally {
    await runtime.close();
  }
});

test('a guide and a help topic each answer on an address of their own', async () => {
  const runtime = await running(hosted);
  try {
    const guide = await (await fetch(runtime.origin + '/navody/kontrolni-hlaseni')).text();
    const topic = await (await fetch(runtime.origin + '/docs/zalohy')).text();

    assert.match(guide, /<h1>Kontrolní hlášení: kdo ho podává, kdy a\u00a0jak<\/h1>/);
    assert.match(guide, /"@type":"FAQPage"/);
    assert.match(topic, /<h1>Zálohovat a\u00a0načíst zálohu<\/h1>/);
    assert.match(topic, /"@type":"BreadcrumbList"/);
    assert.match(topic, /Stažený soubor uložte mimo zařízení/);
  } finally {
    await runtime.close();
  }
});

test('the landing page and the VAT guides offer the product video with its chapters', async () => {
  const runtime = await running(hosted);
  try {
    for (const path of ['/', '/navody/priznani-k-dph', '/navody/kontrolni-hlaseni']) {
      const response = await fetch(runtime.origin + path);
      const page = await response.text();

      assert.match(page, /"@type":"VideoObject"/);
      assert.match(
        page,
        /"@type":"Clip","name":"Přiznání k DPH a kontrolní hlášení","startOffset":53/,
      );
      assert.match(page, /href="https:\/\/www\.youtube\.com\/watch\?v=91xaIZyyuAs"/);
      assert.match(
        response.headers.get('content-security-policy') ?? '',
        /frame-src https:\/\/www\.youtube-nocookie\.com;/,
      );
      const thumbnail = page.match(/"thumbnailUrl":"([^"]+)"/);
      assert.ok(thumbnail);
      assert.equal((await fetch(thumbnail[1])).headers.get('content-type'), 'image/webp');
    }
    const otherGuide = await (await fetch(runtime.origin + '/navody/vzor-faktury')).text();
    assert.doesNotMatch(otherGuide, /VideoObject/);
  } finally {
    await runtime.close();
  }
});

test('the application allows no embedded players', async () => {
  const runtime = await running(hosted);
  try {
    const application = await fetch(runtime.origin + '/app');

    assert.doesNotMatch(application.headers.get('content-security-policy') ?? '', /frame-src/);
  } finally {
    await runtime.close();
  }
});

test('an unknown address answers 404 while the application still opens', async () => {
  const runtime = await running(hosted);
  try {
    const unknown = await fetch(runtime.origin + '/neexistuje');
    const application = await fetch(runtime.origin + '/app');

    assert.equal(unknown.status, 404);
    assert.match(await unknown.text(), /Stránka nenalezena/);
    assert.equal(application.status, 200);
    assert.match(await application.text(), /<div id="root"><\/div>/);
  } finally {
    await runtime.close();
  }
});

test('crawlers find the sitemap and language models a description of the product', async () => {
  const runtime = await running(hosted);
  try {
    const robots = await (await fetch(runtime.origin + '/robots.txt')).text();
    const sitemap = await (await fetch(runtime.origin + '/sitemap.xml')).text();
    const description = await (await fetch(runtime.origin + '/llms.txt')).text();

    assert.match(robots, new RegExp(`Sitemap: ${runtime.origin}/sitemap.xml`));
    assert.match(
      sitemap,
      new RegExp(
        `<loc>${runtime.origin}/navody/vzor-faktury</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`,
      ),
    );
    assert.match(
      sitemap,
      new RegExp(
        `<loc>${runtime.origin}/navody/fakturacni-program-zdarma-pro-osvc</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`,
      ),
    );
    assert.match(description, /^# Tvůj Doklad/);
    assert.match(description, /## Pro koho se hodí a pro koho ne/);
    assert.match(description, /59 Kč měsíčně nebo 499 Kč ročně bez DPH/);

    const indexNow = await fetch(runtime.origin + '/c8f4a91e7b2d4063a5e18f3c9d70b24a.txt');
    assert.equal(indexNow.status, 200);
    assert.equal(await indexNow.text(), 'c8f4a91e7b2d4063a5e18f3c9d70b24a');

    const seznam = await fetch(runtime.origin + '/seznam-wmt-QPzJSGl2mRhLMCLSemz5gBrDESKXT5qB.txt');
    assert.equal(seznam.status, 200);
    assert.equal((await seznam.text()).trim(), 'QPzJSGl2mRhLMCLSemz5gBrDESKXT5qB');
  } finally {
    await runtime.close();
  }
});

test('search engines can crawl the application but do not index it', async () => {
  const runtime = await running(hosted);
  try {
    const robots = await (await fetch(runtime.origin + '/robots.txt')).text();
    const application = await fetch(runtime.origin + '/app');
    const landing = await fetch(runtime.origin + '/');

    assert.doesNotMatch(robots, /Disallow: \/app/);
    assert.equal(application.status, 200);
    assert.equal(application.headers.get('x-robots-tag'), 'noindex');
    assert.equal(landing.headers.get('x-robots-tag'), null);
  } finally {
    await runtime.close();
  }
});

test('trailing slashes and index.html redirect permanently to the canonical address', async () => {
  const runtime = await running(hosted);
  try {
    const slash = await fetch(runtime.origin + '/navody/?ref=1', { redirect: 'manual' });
    assert.equal(slash.status, 301);
    assert.equal(slash.headers.get('location'), `${runtime.origin}/navody?ref=1`);

    const indexHtml = await fetch(runtime.origin + '/index.html?x=1', { redirect: 'manual' });
    assert.equal(indexHtml.status, 301);
    assert.equal(indexHtml.headers.get('location'), `${runtime.origin}/?x=1`);

    const missing = await fetch(runtime.origin + '/neexistuje/', { redirect: 'manual' });
    assert.equal(missing.status, 404);
  } finally {
    await runtime.close();
  }
});

test('the www alias redirects permanently to the same page on the public origin', async () => {
  const runtime = await running(hosted);
  try {
    const { hostname, port, host } = new URL(runtime.origin);
    const response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) =>
      request({ hostname, port, path: '/docs?x=1', headers: { Host: `www.${host}` } }, resolve)
        .on('error', reject)
        .end(),
    );
    response.resume();

    assert.equal(response.statusCode, 301);
    assert.equal(response.headers.location, `${runtime.origin}/docs?x=1`);
  } finally {
    await runtime.close();
  }
});

test('crawler visits to public pages reach analytics while people and the application stay unreported', async () => {
  const reported: { url: string; title: string }[] = [];
  const analytics: typeof fetch = async (input, init) => {
    if (String(input) === 'https://analytics.example.test/api/send')
      reported.push(JSON.parse(init!.body as string).payload);
    return Response.json({});
  };
  const runtime = await running(
    { ...hosted, analyticsUrl: 'https://analytics.example.test', crawlerWebsiteId: 'crawlers' },
    analytics,
  );
  const googlebot = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
  const person = 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0';
  try {
    await fetch(runtime.origin + '/docs?email=private@example.test', {
      headers: { 'User-Agent': googlebot },
    });
    await fetch(runtime.origin + '/robots.txt', { headers: { 'User-Agent': googlebot } });
    await fetch(runtime.origin + '/app', { headers: { 'User-Agent': googlebot } });
    await fetch(runtime.origin + '/docs', { headers: { 'User-Agent': person } });

    assert.deepEqual(
      reported.map(({ url, title }) => ({ url, title })),
      [
        { url: '/docs', title: 'Googlebot' },
        { url: '/robots.txt', title: 'Googlebot' },
      ],
    );
  } finally {
    await runtime.close();
  }
});

test('each article exposes its own photo and a Markdown version pointing back to the article', async () => {
  const runtime = await running(hosted);
  try {
    const index = await (await fetch(runtime.origin + '/navody')).text();
    const paths = Array.from(index.matchAll(/href="(\/navody\/[^"]+)"/g), (match) => match[1]);
    assert.ok(paths.includes('/navody/vzor-faktury'));
    for (const path of paths) {
      const url = runtime.origin + path;
      const page = await (await fetch(url)).text();
      assert.ok(page.includes(`type="text/markdown" href="${url}.md"`));
      const photo = page.match(/property="og:image" content="([^"]+)"/);
      assert.ok(photo);
      assert.equal((await fetch(photo[1])).headers.get('content-type'), 'image/webp');
      const article = await fetch(url + '.md');
      assert.equal(article.headers.get('link'), `<${url}>; rel="canonical"`);
      assert.ok((await article.text()).includes(`(${url})`));
    }
  } finally {
    await runtime.close();
  }
});

test('both invoice templates can be downloaded as Word and PDF files without an account', async () => {
  const runtime = await running(hosted);
  try {
    const page = await (await fetch(runtime.origin + '/navody/vzor-faktury')).text();
    for (const issuer of ['platce', 'neplatce']) {
      for (const format of ['docx', 'pdf']) {
        const path = `/vzory/faktura-${issuer}-dph.${format}`;
        assert.ok(page.includes(`href="${path}"`));
        const file = await fetch(runtime.origin + path);
        assert.equal(file.status, 200);
        assert.equal(
          file.headers.get('content-type'),
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        );
        assert.equal(
          Buffer.from(await file.arrayBuffer())
            .subarray(0, 2)
            .toString(),
          format === 'pdf' ? '%P' : 'PK',
        );
      }
    }
  } finally {
    await runtime.close();
  }
});

test('a self-hosted installation identifies its own AI endpoint in the privacy information', async () => {
  const runtime = await running({
    ...hosted,
    selfHosted: true,
    aiEnabled: true,
    aiBaseUrl: 'https://vision.example.test/v1',
    aiModel: 'synthetic-vision',
  });
  try {
    const response = await fetch(runtime.origin + '/privacy');
    const page = await response.text();
    assert.equal(response.status, 200);
    assert.match(page, /<strong>vision\.example\.test<\/strong>/);
    assert.match(page, /Synthetic Operator/);
    assert.doesNotMatch(page, /Scaleway|Hetzner/);
    assert.doesNotMatch(
      page.match(/<section class="operator".*?<\/section>/)?.[0] ?? '',
      /plátce DPH/,
    );
  } finally {
    await runtime.close();
  }
});
