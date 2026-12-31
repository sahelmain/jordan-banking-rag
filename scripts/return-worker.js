// This file is bundled as guide-sw.js. A release has one snapshot of the
// public UI. No request data is ever inserted into the cache.
const base = self.registration.scope;
const prefix = 'jordan-pay-guide/' + base + '#';
const version = GUIDE_REVISION;
const current = prefix + version;
const files = new Map(GUIDE_MANIFEST.map(([file, hash]) => [new URL(file, base).href, hash]));

const reader = new Map(READER_MANIFEST.map(([file, hash]) => [new URL(file, base).href, hash]));
async function readerAsset(url, request) {
  // Only static, fingerprinted decoder/model bytes can enter this cache.
  // No submitted file, path chosen by the user, or parsed text is a cache key.
  try {
    const hit = await caches.match(url, { cacheName: current, ignoreVary: true });
    if (hit) return hit;
  } catch {}
  const response = await fetch(request, {
    integrity: 'sha256-' + reader.get(url),
    redirect: 'error',
  });
  if (response.ok && response.type === 'basic') {
    try {
      const cache = await caches.open(current);
      await cache.put(url, response.clone());
    } catch {}
  }
  return response;
}
async function asset([url, hash]) {
  // A versioned page URL avoids pairing an old page with a newer index.
  const source = url === base ? base + '?v=' + version : url;
  for (const cache of ['force-cache', 'reload']) {
    try {
      const response = await fetch(source, {
        integrity: 'sha256-' + hash,
        cache,
        referrerPolicy: 'no-referrer',
        redirect: 'error',
      });
      if (response.status === 200 && response.type === 'basic') return [url, response];
    } catch {
      // A bad copy can outlive a failed installation in the HTTP cache.
      // Request fresh bytes once, keeping the same integrity check.
    }
  }
  throw Error('Incomplete guide');
}

async function save() {
  const verified = await Promise.all([...files].map(asset));
  const store = await caches.open(current);
  try {
    await Promise.all(verified.map(([url, response]) => store.put(url, response)));
    await self.skipWaiting();
  } catch (error) {
    await caches.delete(current);
    throw error;
  }
}

self.addEventListener('install', (event) => event.waitUntil(save()));
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== current) await caches.delete(name);
    })(),
  );
});
self.addEventListener('message', (event) => {
  if (event.data === 'guide-version' && event.source?.url.startsWith(base))
    event.source.postMessage({ guideVersion: version });
});

async function cached(url, request) {
  try {
    const result = await caches.match(url, { cacheName: current, ignoreVary: true });
    if (result) return result;
  } catch {
    // Storage can be disabled or reclaimed while a tab is open.
  }
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  // Source links, custom query strings, the model and every URL outside
  // this release go through normal browser handling.
  let url = request.url.split('#', 1)[0];
  if (url === base + 'index.html') url = base;
  if (reader.has(url)) {
    event.respondWith(readerAsset(url, request));
    return;
  }
  if (!files.has(url) || (url === base && request.mode !== 'navigate')) return;
  event.respondWith(cached(url, request));
});
