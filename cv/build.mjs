// Renders cv/cv.html to public/Pratik-Regmi-CV.pdf with headless Chrome.
//   npm run cv                       build the PDF
//   npm run cv -- --png preview.png  also save a PNG preview of the page
// Uses the Chrome DevTools Protocol directly, so it needs no extra packages
// (Node 22+ for the built-in WebSocket). Set CHROME_PATH if Chrome lives elsewhere.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = join(here, 'cv.html')
const output = resolve(here, '..', 'public', 'Pratik-Regmi-CV.pdf')
const pngArg = process.argv.indexOf('--png')
const pngPath = pngArg > -1 ? resolve(process.argv[pngArg + 1]) : null

const candidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean)
const chromePath = candidates.find((p) => existsSync(p))
if (!chromePath) {
  console.error('Chrome not found. Set CHROME_PATH to your Chrome or Chromium binary.')
  process.exit(1)
}
if (typeof WebSocket === 'undefined') {
  console.error('This script needs Node 22 or newer (built-in WebSocket).')
  process.exit(1)
}

const profile = mkdtempSync(join(tmpdir(), 'cv-chrome-'))
const port = 9500 + Math.floor(Math.random() * 400)
const chrome = spawn(
  chromePath,
  ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'],
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function cleanup() {
  chrome.kill()
  // Only the throwaway profile this script created above.
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 300)
}

try {
  let target
  for (let i = 0; i < 80 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      target = list.find((t) => t.type === 'page')
    } catch {
      /* Chrome still starting */
    }
    if (!target) await sleep(150)
  }
  if (!target) throw new Error('Could not connect to Chrome.')

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)))
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolveMsg, reject) => {
      const mid = ++id
      pending.set(mid, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolveMsg(m.result)))
      ws.send(JSON.stringify({ id: mid, method, params }))
    })
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value

  await send('Page.enable')
  // A4 at 96 dpi, so the on-screen layout matches the printed page.
  await send('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 2, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(source).href })
  for (let i = 0; i < 100 && (await evaluate('document.readyState')) !== 'complete'; i++) await sleep(50)
  await evaluate('document.fonts.ready.then(() => true)')

  // Space left under each column's last block, in mm (negative = cut off at the page edge).
  const fit = await evaluate(`(() => {
    const mm = 96 / 25.4
    const columns = [...document.querySelectorAll('main, aside')].map((el) => {
      const box = el.getBoundingClientRect()
      const padding = parseFloat(getComputedStyle(el).paddingBottom)
      const last = el.lastElementChild.getBoundingClientRect().bottom
      return { name: el.tagName.toLowerCase(), free: Math.round(((box.bottom - padding - last) / mm) * 10) / 10 }
    })
    const fonts = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family)
    return { columns, fonts: [...new Set(fonts)] }
  })()`)
  console.log(`Space left: ${fit.columns.map((c) => `${c.name} ${c.free} mm`).join(', ')}`)
  const cut = fit.columns.filter((c) => c.free < 0)
  if (cut.length) {
    console.error(`Content runs off the page: ${cut.map((c) => `${c.name} by ${-c.free} mm`).join(', ')}. Shorten it or tighten the spacing.`)
    process.exitCode = 1
  }
  console.log(`Fonts loaded: ${fit.fonts.join(', ') || 'none'}`)

  if (pngPath) {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'))
    console.log(`Preview: ${pngPath}`)
  }

  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false })
  writeFileSync(output, Buffer.from(pdf.data, 'base64'))
  console.log(`CV written: ${output}`)
  ws.close()
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exitCode = 1
} finally {
  cleanup()
}
