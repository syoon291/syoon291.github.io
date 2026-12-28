import { $, $$, action, copyText, esc, fileDownload, icon, notice, openSheet } from './common/ui.js'
import { cities, cover } from './model.js'

// A public link selects a shipped day. Never serialize an edited route, even
// into the fragment, or forward tracking parameters from the current page.
export function dayFromLink(hash) {
  const match = /^#([a-z]+)\/([1-9]\d?)$/.exec(hash)
  const city = match && cities.find(item => item.id === match[1])
  const day = match && Number(match[2]) - 1
  return city?.days[day] ? { city: city.id, day } : null
}

export function dayURL(url, { city, day }) {
  const dest = new URL('./', url)
  const hash = '#' + city + '/' + (day + 1)
  if (!dayFromLink(hash)) throw Error('Choose a day to share.')
  dest.hash = hash
  return dest.href
}

// These static images encode the public address, independent of this
// browser's history, settings or edits. No requests to a QR service.
export function dayCode({ city, day }) {
  if (!dayFromLink('#' + city + '/' + (day + 1))) throw Error('Choose a day to share.')
  return 'qr/' + city + '-' + (day + 1) + '.png'
}

function checkWorker(worker, repair) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    const finish = result => {
      clearTimeout(timeout)
      channel.port1.close()
      resolve(result)
    }
    const timeout = setTimeout(() => finish({ ready: false }), repair ? 60000 : 8000)
    channel.port1.onmessage = event => finish(event.data)
    channel.port1.onmessageerror = () => finish({ ready: false })
    try {
      worker.postMessage({ type: repair ? 'repair' : 'check' }, [channel.port2])
    } catch (error) {
      clearTimeout(timeout)
      channel.port1.close()
      reject(error)
    }
  })
}

const hints = {
  pending: ['download', 'Saving guides…', 'Keep this page open for the first download. It’s about 8 MB.'],
  ready: ['check', 'Ready offline', 'All six days, four street maps, photos, phrases and field notes are saved here.'],
  retry: ['warn', 'Check offline', 'Some files may be missing. Connect to the internet and try again, or save one day as a guide.'],
  unavailable: ['info', 'Offline options', 'This browser can’t store the whole app. Save a day as an offline guide instead.']
}

export function mountPhone({ state, render }) {
  let sw
  try { sw = navigator.serviceWorker } catch { /* Restricted storage. The online guide still works. */ }
  const scope = new URL('./', location.href).href
  const workerURL = new URL('sw.js', scope).href
  let status = 'pending', prompt, currentCheck = 0, updated = false
  let installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

  function paintStatus() {
    const [symbol, title, detail] = hints[status]
    for (const button of $$('[data-offline]')) {
      button.dataset.status = status
      const dock = button.closest('#dock')
      button.innerHTML = icon(dock && status === 'ready' ? 'check' : symbol, dock ? 21 : 17) +
        '<span>' + (dock ? 'Offline' : title) + '</span>'
      button.setAttribute('aria-label', dock ? 'Offline options · ' + title : title + ' · Offline and installation')
    }
    const summary = $('#offline-state')
    if (summary) {
      summary.innerHTML = `<strong>${icon(symbol)} ${title}</strong><p>${detail}</p>`
      $('#retry-offline').hidden = status !== 'retry'
      $('#offline-update').hidden = !updated
      $('#install-app').hidden = !prompt || installed
      $('#install-steps').hidden = !!installed
      $('#installed').hidden = !installed
    }
  }

  // The old worker stays active if an update is waiting for other tabs.
  // An active registration alone does not prove the full cache is present.
  async function inspect(repair = false) {
    const run = ++currentCheck
    function set(next) {
      if (run === currentCheck) { status = next; paintStatus() }
    }
    if (!sw || !window.isSecureContext) return set('unavailable')
    if (repair) set('pending')
    try {
      let reg = await sw.getRegistration(scope)
      if (reg?.scope !== scope || reg.active?.scriptURL !== workerURL) {
        reg = await sw.register(workerURL, { scope, updateViaCache: 'none' })
      }
      if (run !== currentCheck) return
      const updateHint = () => {
        updated = !!reg.waiting
        paintStatus()
      }
      updateHint()
      const watch = () => {
        const worker = reg.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') updateHint()
          if (worker.state === 'activated' && run === currentCheck) inspect()
          if (worker.state === 'redundant' && !reg.active) set('retry')
        })
      }
      watch()
      reg.onupdatefound = watch
      const worker = reg.active
      if (!worker || worker.state !== 'activated' || worker.scriptURL !== workerURL) {
        // WebKit can deliver controllerchange during activation. Recheck on
        // activation too, even if this page was the very first visit.
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'activated' && run === currentCheck) inspect()
        }, { once: true })
        set('pending')
        setTimeout(() => { if (run === currentCheck && status === 'pending') set('retry') }, 60000)
        return
      }
      const result = await checkWorker(worker, repair)
      set(result?.ready ? 'ready' : 'retry')
    } catch {
      set('retry')
    }
  }

  function offline() {
    openSheet(matchMedia('(min-width: 801px)').matches ? 'Offline & installation' : 'On this phone', `
      <div class="callout" id="offline-state" role="status"></div>
      <button type="button" class="btn soft" data-do="retry-offline" id="retry-offline" hidden>${icon('undo')} Retry download</button>
      <p class="small muted" id="offline-update" hidden>A new version is ready. Close all Side Trips windows and reopen to switch versions.</p>
      <p class="small muted">Directions, source links and fresh posts need a connection. Check here before leaving Wi-Fi.</p>
      <div class="stack rule" id="install-steps">
        <h3>Add to Home Screen</h3>
        <div class="scan-device">
          <img src="qr/open.png" width="172" height="172" alt="QR code to open Side Trips on your phone">
          <p><strong>Open on your phone</strong><br>Scan with your phone’s camera. Once the guide opens, follow the steps below.</p>
        </div>
        <button type="button" id="install-app" class="btn primary" data-do="install" hidden>${icon('add')} Install Side Trips</button>
        <p><strong>iPhone</strong> · In Safari, tap Share ${icon('share', 16)}, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.</p>
        <p><strong>Android</strong> · In Chrome, open the menu, then choose Add to Home screen or Install app.</p>
        <p class="small muted">Open the new icon once while online. Wait for “Ready offline” there before you import a backup. The installed app may use separate storage.</p>
      </div>
      <p id="installed" class="pine" hidden>${icon('check')} Opened as an app</p>
      <div class="stack rule">
        <h3>Take a copy</h3>
        ${action('Save a day or calendar','take','','download','primary')}
        ${action('All six walks (PDF)','six-walks','','download')}
        <p class="small muted">The 13-page PDF includes maps and phrases for the original walks. It leaves out your edits.</p>
        ${action('Backup & restore','backup','','lock')}
        <p class="small muted">Edits stay in this browser. Save a private backup before clearing site data or changing devices.</p>
      </div>`)
    paintStatus()
    if (status !== 'pending') inspect()
  }

  function sharing() {
    const city = cities.find(item => item.id === state.city)
    const title = city.name + ' · Day ' + (state.day + 1)
    const url = dayURL(location.href, state)
    openSheet('Share a day', `
      <div class="share-cover"><img src="${cover(city).src}" alt="">
        <div><strong>${esc(title)}</strong><br>${esc(city.days[state.day].title)}</div></div>
      <p>This link opens the city and day on someone else’s device. They’ll see their own version. Your changes, dates, pins and notes stay here.</p>
      ${navigator.share ? action('Share link','share-url','','share','primary') : ''}
      ${action('Copy day link','copy-url','','copy',navigator.share ? '' : 'primary')}
      <details class="scan-day" ${matchMedia('(min-width: 801px)').matches ? 'open' : ''}>
        <summary>Scan to open this day on another phone</summary>
        <img src="${dayCode(state)}" width="188" height="188" alt="QR code for ${esc(title)}">
        <p class="small muted">Point the other phone’s camera at this code. It opens the public day guide.</p>
      </details>
      <div class="stack rule"><h3>Share your edited route</h3>
        <p class="small muted">Save the day as a guide with your chosen stops and times. You decide whether to include notes.</p>
        ${action('Save a day or calendar','take','','download')}
      </div>`)
    $('[data-do="copy-url"]').addEventListener('click', () => copyText(url))
    $('[data-do="share-url"]')?.addEventListener('click', async () => {
      try { await navigator.share({ title: 'Side Trips · ' + title, url }) }
      catch (error) { if (error.name !== 'AbortError') notice('Sharing isn’t available. Try Copy day link.') }
    })
  }

  $('#dock').innerHTML = `
    ${action('Day plan','plan','','list')}
    ${action('Map','map','','travel')}
    <button class="btn" data-do="reports" aria-label="Field notes">${icon('notes')}Notes</button>
    ${action('Phrases','phrases','','translate')}
    <button class="btn" data-offline data-do="offline">Offline</button>`
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-do]')
    switch (button?.dataset.do) {
      case 'offline': return offline()
      case 'share-day': return sharing()
      case 'retry-offline': return inspect(true)
      case 'six-walks':
        // Fetch through the worker. Some browsers take direct downloads to the network.
        button.disabled = true
        try {
          const response = await fetch('six-walks.pdf', { credentials: 'omit', redirect: 'error' })
          if (!response.ok || !response.headers.get('Content-Type')?.startsWith('application/pdf')) throw Error()
          fileDownload('Side-Trips-Six-Walks.pdf', await response.blob(), 'application/pdf')
        } catch {
          notice('Couldn’t save the PDF. Connect to the internet and try again.')
        } finally {
          button.disabled = false
        }
        return
      case 'install':
        if (!prompt) return
        try { await prompt.prompt() }
        catch { notice('Use the steps below to add the app.') }
        prompt = null
        paintStatus()
    }
  })
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    prompt = event
    paintStatus()
  })
  window.addEventListener('appinstalled', () => { installed = true; prompt = null; paintStatus() })
  window.addEventListener('hashchange', () => {
    const target = dayFromLink(location.hash)
    if (!target) return
    if ($('#sheet').open) {
      history.replaceState(null, '', dayURL(location.href, state))
      return notice('Close the open panel before switching days.')
    }
    Object.assign(state, target)
    render()
    window.scrollTo(0, 0)
  })
  sw?.addEventListener('controllerchange', () => inspect())
  window.addEventListener('online', () => inspect())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') inspect()
  })
  inspect()
  return () => {
    if (dayFromLink(location.hash)) history.replaceState(null, '', dayURL(location.href, state))
    paintStatus()
  }
}
