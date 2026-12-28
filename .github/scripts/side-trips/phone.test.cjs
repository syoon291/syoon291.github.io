const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { resolve } = require('node:path')
const { runInNewContext } = require('node:vm')
const { root, source, files, version, digest } = require('./cache-version.cjs')
const { cities, readState } = require('../../../side-trips/model.js')
const { dayFromLink, dayURL, dayCode } = require('../../../side-trips/phone.js')

const scope = 'https://example.test/side-trips/'
const own = 'side-trips-shell-' + version
const absolute = path => new URL(path, scope).href
const text = path => readFileSync(resolve(root, path), 'utf8')

test('Links select each valid day, even from index.html, without exporting any private state', () => {
  let days = 0
  for (const c of cities) {
    c.days.forEach((_, day) => {
      const state = readState({ city: c.id, day, done: ['sapporo/odori'] })
      state.plans[c.id].notes = { odori: 'Private sample' }
      state.plans[c.id].date = '2027-06-01'
      const url = dayURL(scope + 'index.html?tracking=remove#previous', state)
      assert.equal(url, scope + '#' + c.id + '/' + (day + 1))
      assert.deepEqual(dayFromLink(new URL(url).hash), { city: c.id, day })
      assert.equal(dayCode(state), 'qr/' + c.id + '-' + (day + 1) + '.png')
      assert.ok(files.includes(dayCode(state)))
      days++
    })
  }
  assert.equal(days, 6)
  assert.ok(files.includes('qr/open.png'))
  assert.throws(() => dayCode({ city: '../invalid', day: 0 }))
  for (const hash of ['', '#app', '#sapporo/0', '#sapporo/01', '#kobe/3', '#cebu/2', '#unknown/1',
    '#sapporo/1?notes=sample', '#cebu/1/extra', '#sapporo%2F1', '#__proto__/1', '#constructor/1']) {
    assert.equal(dayFromLink(hash), null)
  }
  assert.throws(() => dayURL(scope, { city: 'not-a-city', day: 0 }))
})

test('App scope, icons, CSP, mobile launch and shortcut destinations are explicit', () => {
  const doc = text('index.html')
  const manifest = JSON.parse(text('manifest.webmanifest'))
  for (const field of ['id', 'scope', 'start_url']) assert.equal(absolute(manifest[field]), scope)
  assert.equal(manifest.display, 'standalone')
  assert.deepEqual(manifest.shortcuts.map(s => dayFromLink(new URL(s.url, scope).hash).city), cities.map(c => c.id))
  for (const size of [180, 192, 512]) {
    const path = 'icons/compass-' + size + '.png'
    const bytes = readFileSync(resolve(root, path))
    assert.equal(bytes.readUInt32BE(16), size)
    assert.equal(bytes.readUInt32BE(20), size)
    if (size === 180) assert.ok(doc.includes(path))
    else assert.ok(manifest.icons.some(icon => icon.src === path && icon.sizes === size + 'x' + size))
  }
  assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable'))
  assert.match(doc, /script-src 'self';/)
  assert.match(doc, /form-action 'none'/)
  assert.match(doc, /content="no-referrer"/)
  assert.doesNotMatch(doc, /unsafe-inline|unsafe-eval|<script[^>]+src="https?:/i)
  assert.match(doc, /connect-src 'self' https:\/\/public\.api\.bsky\.app https:\/\/mastodon\.social https:\/\/www\.youtube\.com\/oembed;/)
})

test('The offline pocket guide is a 13-page PDF of the six original walks', () => {
  const pdf = readFileSync(resolve(root, 'six-walks.pdf')).toString('latin1')
  assert.ok(files.includes('six-walks.pdf'))
  assert.ok(pdf.startsWith('%PDF-'))
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)?.length, 13)
  assert.ok(pdf.trimEnd().endsWith('%%EOF'))
})

test('All executable files, images, map extracts and fonts are bundled and versioned', () => {
  const disk = readdirSync(root, { recursive: true })
    .filter(path => /\.(js|css|svg|png|jpg|json|webmanifest|html|pdf)$/.test(path))
    .filter(path => !['sw.js', 'package.json', 'icons/compass.svg'].includes(path))
    .map(path => path === 'index.html' ? './' : path)
  const fonts = ['../fonts/instrument-regular.woff2', '../fonts/inter-latin.woff2']
  assert.deepEqual([...files].sort(), [...disk, ...fonts].sort())
  assert.equal(version, digest(), 'Refresh the offline version with node .github/scripts/side-trips/cache-version.cjs --write')
  assert.equal(files.length, new Set(files).size)
  for (const file of files) assert.ok(absolute(file).startsWith(scope) || fonts.includes(file))
})

function harness() {
  const events = new Map()
  const stores = new Map()
  const network = []
  const clients = { claims: 0, async claim() { this.claims++ } }
  function open(key) {
    if (!stores.has(key)) {
      const records = new Map()
      stores.set(key, {
        async keys() { return [...records.keys()].map(url => new Request(url)) },
        async addAll(requests) {
          for (const req of requests) {
            assert.equal(req.credentials, 'omit')
            assert.equal(req.referrerPolicy, 'no-referrer')
            assert.equal(req.redirect, 'error')
            assert.equal(req.cache, 'reload')
            network.push(req.url)
            if (req.url === stores.blocked) throw Error('Network unavailable')
          }
          for (const req of requests) records.set(req.url, 'cached ' + req.url)
        },
        async match(url) { return records.get(url) },
        forget(url) { records.delete(url) }
      })
    }
    return stores.get(key)
  }
  runInNewContext(source, {
    URL, Request,
    self: { registration: { scope }, clients, addEventListener(name, handler) { events.set(name, handler) } },
    caches: { open: async key => open(key), keys: async () => [...stores.keys()], delete: async key => stores.delete(key) },
    fetch: req => { network.push(req.url); return 'network ' + req.url }
  })
  function run(type, data = {}) {
    let work
    const track = promise => { work = promise }
    events.get(type)({ waitUntil: track, respondWith: track, ...data })
    return work
  }
  async function message(type, url = scope) {
    let result
    await run('message', { data: { type }, source: { url }, ports: [{ postMessage(value) { result = value } }] })
    return result
  }
  function request(url, opts = {}) {
    return run('fetch', { request: { url, mode: 'same-origin', method: 'GET', headers: new Headers(), ...opts } })
  }
  return { clients, network, stores, open, run, message, request }
}

test('Installation is atomic and readiness requires the complete bundle', async () => {
  const { open, run, stores, message, network } = harness()
  const map = absolute('maps/cebu.json')
  stores.blocked = map
  await assert.rejects(run('install'), /Network unavailable/)
  assert.equal((await open(own).keys()).length, 0)
  assert.equal((await message('check')).ready, false)
  stores.blocked = null
  await run('install')
  assert.equal((await message('check')).ready, true)
  open(own).forget(map)
  network.length = 0
  assert.equal((await message('check')).missing, 1)
  assert.equal(await message('repair', 'https://example.test/workout/'), undefined)
  assert.equal(await message('erase'), undefined)
  assert.equal(network.length, 0)
  stores.blocked = map
  assert.equal((await message('repair')).ready, false)
  stores.blocked = null
  network.length = 0
  assert.equal((await message('repair')).ready, true)
  assert.deepEqual(network, [map])
})

test('Only Side Trips versions are retired. Live lookups, siblings, subresources with queries and ranges bypass the worker', async () => {
  const { run, stores, open, request, network, clients } = harness()
  const others = ['other-app-cache', 'side-trips-shell-custom', 'liftlog.v1']
  const old = 'side-trips-shell-1111111111111111'
  for (const key of [...others, old]) open(key)
  await run('install')
  await run('activate')
  assert.deepEqual([...stores.keys()], [...others, own])
  assert.equal(clients.claims, 1)
  network.length = 0
  for (const file of files) assert.equal(await request(absolute(file)), 'cached ' + absolute(file))
  for (const path of ['?campaign=x', 'index.html', 'index.html?source=x', '#sapporo/2', 'index.html?source=x#kobe/2', '#cebu/1']) {
    assert.equal(await request(absolute(path), { mode: 'navigate' }), 'cached ' + scope)
  }
  for (const path of ['unknown', '../shiori/', '../workout/', 'maps/cebu.json?private=x',
    'https://mastodon.social/api/v1/accounts/lookup', 'https://example.invalid/side-trips/']) {
    assert.equal(request(absolute(path), { mode: 'navigate' }), undefined)
  }
  assert.equal(request(scope, { method: 'POST' }), undefined)
  assert.equal(request(scope, { headers: new Headers({ Range: 'bytes=0-8' }) }), undefined)
  assert.equal(network.length, 0)
  open(own).forget(absolute('photos/odori.jpg'))
  assert.equal(await request(absolute('photos/odori.jpg')), 'network ' + absolute('photos/odori.jpg'))
})

test('First WebKit visit rechecks readiness if control changes before activation', async t => {
  const { mountPhone } = require('../../../side-trips/phone.js')
  const tick = () => new Promise(resolve => setImmediate(resolve))
  const worker = Object.assign(new EventTarget(), {
    state: 'activating', scriptURL: absolute('sw.js'),
    postMessage(message, [port]) {
      assert.equal(message.type, 'check')
      port.postMessage({ ready: true })
      port.close()
    }
  })
  const sw = Object.assign(new EventTarget(), {
    controller: worker, async getRegistration() { return { scope, active: worker } }
  })
  const button = { dataset: {}, closest() {}, setAttribute() {} }
  const dock = {}
  const page = {
    addEventListener() {},
    querySelectorAll: selector => selector === '[data-offline]' ? [button] : [],
    querySelector: selector => selector === '#dock' ? dock : null
  }
  const originalTimer = global.setTimeout
  const globals = {
    navigator: { serviceWorker: sw }, document: page, window: { isSecureContext: true, addEventListener() {} },
    location: new URL(scope), matchMedia: () => ({matches:false}),
    setTimeout: (fn, ms) => originalTimer(fn, ms).unref()
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(global, key)
    t.after(() => old ? Object.defineProperty(global, key, old) : delete global[key])
    Object.defineProperty(global, key, { value, configurable: true })
  }
  mountPhone({state:readState(), render() {}})
  await tick()
  sw.dispatchEvent(new Event('controllerchange'))
  await tick()
  assert.equal(button.dataset.status, 'pending')
  worker.state = 'activated'
  worker.dispatchEvent(new Event('statechange'))
  for (let i = 0; i < 6 && button.dataset.status === 'pending'; i++) await tick()
  assert.equal(button.dataset.status, 'ready')
  Object.defineProperty(global.navigator, 'serviceWorker', {get() { throw Error('restricted') }})
  mountPhone({state:readState(), render() {}})
  assert.equal(button.dataset.status, 'unavailable')
})
