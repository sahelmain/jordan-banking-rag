// Run the built service worker through installation, activation and use.
// The simulated network reads release files only. It checks the actual
// integrity metadata, and can serve a stale copy of one of the assets.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';

export async function checkSnapshot(version) {
  const scope = 'https://example.invalid/project/';
  const script = await readFile('dist/guide-sw.js', 'utf8');
  const events = {};
  const stored = new Map();
  const removed = [],
    attempts = [];
  const cacheName = 'jordan-pay-guide/' + scope + '#' + version;
  let damaged = true,
    installed = false,
    claimed = false;
  const caches = {
    async keys() {
      return [cacheName, 'jordan-pay-guide/' + scope + '#old', 'another-project'];
    },
    async open(name) {
      assert.equal(name, cacheName);
      return { put: (url, data) => stored.set(url, data) };
    },
    async delete(name) {
      removed.push(name);
    },
    async match(url, opts) {
      assert.equal(opts.cacheName, cacheName);
      return stored.get(url);
    },
  };
  async function fetch(url, options) {
    const target = new URL(url);
    assert(url.startsWith(scope));
    assert.equal(target.search, '?v=' + version);
    const name = target.pathname.slice('/project/'.length) || 'index.html';
    const bytes = await readFile('dist/' + name);
    const digest = createHash('sha256').update(bytes).digest('base64');
    assert.equal(options.integrity, 'sha256-' + digest);
    if (name === 'search.mjs') {
      attempts.push(options.cache);
      if (damaged || options.cache !== 'reload') throw Error('Stale asset');
    }
    return { type: 'basic', status: 200, name };
  }
  const self = {
    registration: { scope },
    clients: {
      claim: () => {
        claimed = true;
      },
    },
    skipWaiting: () => {
      installed = true;
    },
    addEventListener: (name, handle) => {
      events[name] = handle;
    },
  };
  runInNewContext(script, { self, URL, caches, fetch });
  const lifecycle = (name) => {
    let task;
    events[name]({
      waitUntil: (p) => {
        task = p;
      },
    });
    return task;
  };
  await assert.rejects(lifecycle('install'), /Incomplete guide/);
  assert(!installed && !stored.size && !removed.length);
  assert.deepEqual(attempts, ['force-cache', 'reload']);
  damaged = false;
  await lifecycle('install');
  assert(installed);
  await lifecycle('activate');
  assert(claimed);
  assert.deepEqual(removed, ['jordan-pay-guide/' + scope + '#old']);
  assert.deepEqual(
    [...stored.values()].map((r) => r.name).sort(),
    [
      'index.html',
      'start.mjs',
      'search.mjs',
      'cities.mjs',
      'worker.mjs',
      'icon.svg',
      'petra.svg',
      'plane.svg',
      'vendor/newsreader.woff2',
      'vendor/newsreader-italic.woff2',
      'vendor/dm-sans.woff2',
    ].sort(),
  );

  async function served(path, mode = 'navigate', method = 'GET') {
    let reply;
    const request = { url: new URL(path, scope).href, mode, method, headers: new Headers() };
    events.fetch({
      request,
      respondWith(p) {
        reply = p;
      },
    });
    return (await reply)?.name;
  }
  assert.equal(await served('./#ask-iban-format'), 'index.html');
  assert.equal(await served('./#order-check'), 'index.html');
  assert.equal(await served('index.html'), 'index.html');
  assert.equal(await served('worker.mjs?v=' + version, 'same-origin'), 'worker.mjs');
  for (const path of [
    './?unlisted=1',
    '../',
    'guide.bin',
    'search.mjs?v=old',
    'https://other.invalid/',
  ])
    assert.equal(await served(path), undefined);
  assert.equal(await served('./', 'navigate', 'POST'), undefined);
  assert.equal(await served('./', 'cors'), undefined);
}
