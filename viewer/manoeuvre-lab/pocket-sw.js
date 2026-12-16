/* Installed only by Pocket Knife's exported app. No API, recording or replay cache. */
const VERSION = '2af6a0195cf4241a';
const PREFIX = 'trackk-pocket-static-v1-';
const CACHE = PREFIX + VERSION;
const ROOT = '/viewer/manoeuvre-lab/';
const META = new URL('pocket-assets.json', self.location).href;
let catalogue = null;
const appUrl = (input) => {
  const url = new URL(input, self.location);
  return (
    url.origin === self.location.origin &&
    url.pathname === ROOT + 'research-catalogue.html' &&
    url.searchParams.get('app') === 'pocket' &&
    url.searchParams.get('lesson') === 'pocket-knife'
  );
};
const staticPath = (path) =>
  !path.includes('..') &&
  !path.includes('//') &&
  !/^\/api(?:\/|$)/.test(path) &&
  /^(?:\/viewer\/|\/three\/|\/models\/)/.test(path) &&
  /\.(?:js|json|css|png|glb|webmanifest|txt)$/.test(path) &&
  !/(?:^|\/)(?:app|replay)\.js$/.test(path);
async function metadata() {
  if (catalogue) return catalogue;
  const cache = await caches.open(CACHE),
    response = await cache.match(META);
  if (!response) throw new Error('Pocket Knife offline asset list is unavailable');
  const next = await response.json();
  if (
    !Array.isArray(next.assets) ||
    !appUrl(next.startUrl) ||
    next.assets.some(
      (path) =>
        typeof path !== 'string' ||
        !path.startsWith('/') ||
        path.includes('..') ||
        path.startsWith('//') ||
        path.startsWith('/api/'),
    )
  )
    throw new Error('Invalid Pocket Knife asset list');
  catalogue = { ...next, paths: new Set(next.assets) };
  return catalogue;
}
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE),
        response = await fetch(META, { cache: 'reload' });
      if (!response.ok) throw new Error('Pocket Knife asset list could not load');
      await cache.put(META, response);
      const info = await metadata();
      await Promise.all(
        info.assets.map(async (path) => {
          const url = new URL(path, self.location).href,
            res = await fetch(url, { cache: 'reload' });
          if (!res.ok) throw new Error('Pocket Knife offline asset could not load: ' + path);
          await cache.put(url, res);
        }),
      );
    })(),
  ),
);
// New versions wait until the installed app closes; never reload an editing tab.
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    request.headers.has('range')
  )
    return;
  const navigation = request.mode === 'navigate';
  if (navigation ? !appUrl(url.href) : !staticPath(url.pathname)) return;
  event.respondWith(
    (async () => {
      if (!navigation) {
        const client = event.clientId ? await self.clients.get(event.clientId) : null;
        if (!client || !appUrl(client.url)) return fetch(request);
      }
      const info = await metadata();
      if (!info.paths.has(url.pathname) && url.href !== META)
        return new Response('This asset is not part of the installed Pocket Knife revision.', {
          status: 404,
          headers: { 'Content-Type': 'text/plain' },
        });
      const cache = await caches.open(CACHE),
        key = new URL(url.pathname, self.location).href;
      // Each revision is an immutable installed bundle. Fetching a newer entry
      // point into this cache can import modules absent from its offline closure.
      // The next worker installs that whole closure and waits for all app tabs.
      return (
        (await cache.match(key)) ??
        new Response(
          'Pocket Knife\u2019s saved copy is incomplete. Reconnect, then close all Pocket Knife tabs and reopen to update.',
          { status: 503, headers: { 'Content-Type': 'text/plain' } },
        )
      );
    })(),
  );
});
