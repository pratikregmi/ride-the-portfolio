/**
 * Puts the reel together: the filmed frames in the order of cut.mjs, the words
 * on top, and the sound.
 *   node tools/reel/build.mjs <frames folder> <sound.wav> <reel.mp4>
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, linkSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CUT, TOTAL } from './cut.mjs'
import { FPS, open } from './stage.mjs'

const [frames, sound, out] = process.argv.slice(2)
const here = dirname(fileURLToPath(import.meta.url))
const name = (i) => String(i).padStart(5, '0')
const fresh = (d) => { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); return d }

const cut = fresh(join(frames, '_cut'))
let n = 0
for (const c of CUT) for (let i = 0; i < c.frames; i++) {
  // The Short is drawn by titles.html, over any picture.
  const from = c.shot === 'short' ? join(frames, 'end', name(0) + '.jpg') : join(frames, c.shot, name(i + (c.from ?? 0)) + '.jpg')
  try { linkSync(from, join(cut, name(n) + '.jpg')) } catch { copyFileSync(from, join(cut, name(n) + '.jpg')) }
  n++
}

const words = fresh(join(frames, '_words'))
const p = await open({ width: 1080, height: 1920, dpr: 1, clear: true, clock: false, gpu: false })
await p.go(pathToFileURL(join(here, 'titles.html')).href)
await p.ev('Promise.all([...document.fonts].map(f=>f.load()).concat([...document.images].map(i=>i.decode())))')
let last = ''
for (let i = 0; i < TOTAL; i++) {
  const file = join(words, name(i) + '.png')
  // A caption at rest looks the same as in the frame before.
  const look = await p.ev(`(draw(${i}),[...document.querySelectorAll('[style]')].map(e=>e.getAttribute('style')).join('|')+document.body.innerText)`)
  if (look === last) linkSync(join(words, name(i - 1) + '.png'), file)
  else await p.still(file)
  last = look
}
await p.close()

mkdirSync(dirname(out), { recursive: true })
execFileSync('ffmpeg', ['-y', '-v', 'error',
  '-framerate', String(FPS), '-i', join(cut, '%05d.jpg'),
  '-framerate', String(FPS), '-i', join(words, '%05d.png'),
  '-i', sound,
  '-filter_complex', '[0:v]scale=1080:1920,format=gbrp[a];[a][1:v]overlay=format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]',
  '-map', '[v]', '-map', '2:a', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(TOTAL / FPS), '-movflags', '+faststart', out], { stdio: 'inherit' })
console.log(`${out}: ${TOTAL / FPS} s`)
process.exit(0)
