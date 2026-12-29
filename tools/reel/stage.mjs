/**
 * Films the built site frame by frame in headless Chrome.
 *
 * The page's own clock is replaced, so each frame moves time on by exactly
 * 1/30 s however long it takes to draw. A busy Mac makes filming slower, never
 * less smooth. No packages needed: it talks to Chrome over its debugging port.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export const FPS = 30
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Runs in the page before anything else. Time passes normally until __film.hold(). */
function clockScript() {
  const real = { now: performance.now.bind(performance), date: Date.now, raf: window.requestAnimationFrame.bind(window), interval: window.setInterval.bind(window) }
  const D = Date
  const t0 = real.now()
  const wall0 = real.date()
  let held = false
  let v = t0
  const now = () => (held ? v : (v = real.now()))
  Performance.prototype.now = function () { return now() }
  window.Date = class extends D {
    constructor(...a) { if (a.length) super(...a); else super(wall0 + now() - t0) }
    static now() { return wall0 + now() - t0 }
  }
  let ids = 1e6
  let frames = new Map()
  const timers = new Map()
  window.requestAnimationFrame = (f) => { const id = ++ids; frames.set(id, f); return id }
  window.cancelAnimationFrame = (id) => void frames.delete(id)
  const add = (f, ms, every, a) => { const id = ++ids; timers.set(id, { f, at: now() + Math.max(every ? 4 : 0, +ms || 0), every: every ? Math.max(4, +ms || 0) : 0, a }); return id }
  window.setTimeout = (f, ms, ...a) => add(f, ms, false, a)
  window.setInterval = (f, ms, ...a) => add(f, ms, true, a)
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id)
  const run = (f, ...a) => { try { typeof f === 'function' ? f(...a) : 0 } catch (e) { console.error(e) } }
  const pump = () => {
    for (const [id, t] of [...timers]) {
      if (t.at > now() || !timers.has(id)) continue
      if (t.every) t.at = Math.max(t.at + t.every, now()); else timers.delete(id)
      run(t.f, ...t.a)
    }
  }
  const draw = () => { const list = frames; frames = new Map(); for (const f of list.values()) run(f, now()) }
  real.interval(() => { if (!held) pump() }, 4)
  const loop = () => { if (!held) draw(); real.raf(loop) }
  real.raf(loop)
  const seen = new WeakSet()
  const css = (ms) => {
    for (const a of document.getAnimations()) {
      try {
        if (!seen.has(a)) { seen.add(a); a.pause(); if (a.currentTime == null) a.currentTime = 0; continue }
        const end = a.effect?.getComputedTiming().endTime ?? Infinity
        const t = (a.currentTime ?? 0) + ms * (a.playbackRate || 1)
        if (t >= end) a.finish(); else a.currentTime = t
      } catch {}
    }
  }
  window.__film = {
    hold() { v = real.now(); held = true; css(0) },
    step: (ms) => new Promise((done) => real.raf(() => { v += ms; pump(); window.__shot?.(ms / 1000); draw(); css(ms); real.raf(() => done(v)) })),
  }
}

export async function open({ width = 540, height = 960, dpr = 2, clear = false, clock = true, gpu = true } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'reel-'))
  const port = 9950 + Math.floor(Math.random() * 40)
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', ...(gpu ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--disable-gpu']), '--hide-scrollbars', `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' })
  // Whatever goes wrong, never leave a browser running.
  const end = () => { chrome.kill('SIGKILL') }
  process.once('exit', end)
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1))
  let target
  for (let i = 0; i < 300 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page') } catch {}
    if (!target) await sleep(100)
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0
  const wait = new Map()
  const logs = []
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id) }
    else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description?.slice(0, 300))
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300))
  }
  const send = (method, params = {}) => new Promise((r, j) => { const i = ++id; wait.set(i, (m) => (m.error ? j(new Error(`${method}: ${m.error.message}`)) : r(m.result))); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false })
  if (clear) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  if (clock) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${clockScript})()` })
  const page = {
    send, ev, logs,
    async go(url, ready = 'document.readyState==="complete"', limit = 90) {
      await send('Page.navigate', { url })
      for (let i = 0; i < limit * 4; i++) { await sleep(250); if (await ev(ready).catch(() => false)) return }
      throw new Error(`${url} was not ready in time`)
    },
    css: (text) => ev(`{const s=document.createElement('style');s.textContent=${JSON.stringify(text)};document.head.append(s)}`),
    hold: () => ev('__film.hold()'),
    /** Moves the page's time on without filming. */
    async skip(seconds) { await ev(`(async()=>{for(let i=0;i<${Math.round(seconds * FPS)};i++)await __film.step(${1000 / FPS})})()`) },
    async still(file) {
      const png = file.endsWith('.png')
      const ask = () => send('Page.captureScreenshot', { format: png ? 'png' : 'jpeg', ...(png ? {} : { quality: 97 }), optimizeForSpeed: true })
      // Chrome now and then never answers when something else has the graphics chip: ask again.
      let r
      for (let i = 0; i < 6 && !r; i++) r = await Promise.race([ask().catch(() => null), sleep(8000)])
      if (!r) throw new Error(`Chrome stopped drawing before ${file}`)
      writeFileSync(file, Buffer.from(r.data, 'base64'))
    },
    /** Films `seconds` into dir/00000.jpg and so on. `each(frame, t)` runs before every frame. */
    async film(dir, seconds, each) {
      rmSync(dir, { recursive: true, force: true })
      mkdirSync(dir, { recursive: true })
      const n = Math.round(seconds * FPS)
      for (let i = 0; i < n; i++) {
        await each?.(i, i / FPS)
        if (!(await Promise.race([ev(`__film.step(${1000 / FPS})`), sleep(30000)]))) throw new Error('The page stopped drawing. Film this shot again.')
        await page.still(join(dir, `${String(i).padStart(5, '0')}.jpg`))
      }
    },
    async close() {
      try { ws.close() } catch {}
      end()
      await sleep(500)
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
    },
  }
  return page
}
