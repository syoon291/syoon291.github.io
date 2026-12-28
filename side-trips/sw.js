// Change the release key with node .github/scripts/side-trips/cache-version.cjs --write.
const VERSION = 'fc6ee4ffa40f4c77'
const PREFIX = 'side-trips-shell-'
const CACHE = PREFIX + VERSION
const FILES = [
  './', 'manifest.webmanifest', 'six-walks.pdf',
  '../fonts/inter-latin.woff2', '../fonts/instrument-regular.woff2',
  'common/base.css', 'common/compass.svg', 'common/ui.js',
  'icons/compass-180.png', 'icons/compass-192.png', 'icons/compass-512.png',
  'qr/open.png', 'qr/sapporo-1.png', 'qr/sapporo-2.png', 'qr/kobe-1.png',
  'qr/kobe-2.png', 'qr/chiangmai-1.png', 'qr/cebu-1.png',
  'trips.css', 'phone.css', 'planner.css', 'reader.css',
  'app.js', 'asia.js', 'evidence.js', 'hours.js', 'japan.js', 'labels.js', 'map.js',
  'model.js', 'notebook.js', 'phone.js', 'picker.js', 'planner.js', 'pocket.js',
  'public-reader.js', 'reader.js', 'route.js', 'safe-copy.js', 'session.js',
  'signals.js', 'social-link.js', 'take.js', 'timing.js', 'walk.js',
  'maps/cebu.json', 'maps/chiangmai.json', 'maps/kobe.json', 'maps/sapporo.json',
  'photos/catalog.js', 'photos/basilica.jpg', 'photos/cebu-city.jpg', 'photos/chedi.jpg',
  'photos/cross.jpg', 'photos/curry.jpg', 'photos/fort.jpg', 'photos/meriken.jpg',
  'photos/nankinmachi.jpg', 'photos/nunobiki.jpg', 'photos/odori.jpg', 'photos/ropeway.jpg',
  'photos/shrine.jpg', 'photos/singh.jpg', 'photos/sunday.jpg', 'photos/tanukikoji.jpg'
]
const scope = self.registration.scope
const assets = new Set(FILES.map(file => new URL(file, scope).href))

// Only the fixed public files above belong here. Saved plans, personal exports and
// live account lookups never enter the service worker cache.
function save(cache, urls) {
  return cache.addAll(urls.map(url => new Request(url, {
    cache: 'reload', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
  })))
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => save(cache, [...assets])))
})

// Let an existing walk finish before switching to the next release. Only
// remove our previous releases, never another app's caches on this origin.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== CACHE && /^side-trips-shell-[a-f0-9]{16}$/.test(key)) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

function assetFor(request) {
  if (request.method !== 'GET' || request.headers.has('range')) return null
  if (assets.has(request.url)) return request.url
  if (request.mode !== 'navigate') return null
  const url = new URL(request.url)
  // A Home Screen shortcut can re-open the document with its day fragment
  // still attached. The document is shared, the page interprets the fragment.
  url.search = ''
  url.hash = ''
  return url.href === scope || url.href === scope + 'index.html' ? scope : null
}

self.addEventListener('fetch', event => {
  const key = assetFor(event.request)
  if (key) event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    return await cache.match(key) || fetch(event.request)
  })())
})

async function missing(cache) {
  const present = new Set((await cache.keys()).map(request => request.url))
  return [...assets].filter(url => !present.has(url))
}

self.addEventListener('message', event => {
  const port = event.ports[0]
  const type = event.data?.type
  if (!port || !event.source?.url.startsWith(scope) || !['check', 'repair'].includes(type)) return
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE)
      let absent = await missing(cache)
      if (absent.length && type === 'repair') {
        await save(cache, absent)
        absent = await missing(cache)
      }
      port.postMessage({ ready: !absent.length, missing: absent.length, version: VERSION })
    } catch {
      port.postMessage({ ready: false })
    }
  })())
})
