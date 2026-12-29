/**
 * The reel's shots. Films the built site, served by `npm run preview`.
 *   node tools/reel/film.mjs <frames folder> [shot ...]     (no shot: all of them)
 */
import { join } from 'node:path'
import { open } from './stage.mjs'

const [out, ...only] = process.argv.slice(2)
if (!out) throw new Error('Say where the frames should go.')
const SITE = process.env.SITE ?? 'http://localhost:5196'
/** The phone layout, drawn at 1080 x 1920. */
const PHONE = { width: 432, height: 768, dpr: 2.5 }
const at = (name) => join(out, name)
const BARE = '.ride-top,.ride-hud,.ride-fps,.ride-toast,.guide,.ride-card,.ride-intro,.ride-next,.ride-pads,.ride-map{opacity:0!important}'

/** Puts a film camera on the bike: places are [left, up, ahead] in metres from it. */
const camera = (p) => p.ev(`(()=>{
  const r=__ride, gl=r.gl, draw=gl.render
  gl.render=function(scene,cam){
    const s=window.__cam
    if(s&&cam===r.camera){
      const b=r.sim.bike, T=s.t, k=Math.min(1,T/s.for), e=s.ease===0?k:k*k*(3-2*k)
      const mix=(a,b)=>a.map((x,i)=>x+(b[i]-x)*e)
      const put=(o)=>{const h=s.fixed?s.fixed.h:b.heading,X=s.fixed?s.fixed.x:b.x,Z=s.fixed?s.fixed.z:b.z;return [X+Math.cos(h)*o[0]+Math.sin(h)*o[2],o[1],Z-Math.sin(h)*o[0]+Math.cos(h)*o[2]]}
      const w=T*1.7, sway=s.sway??0.02
      const pos=put(mix(s.from,s.to)), look=put(mix(s.look,s.lookTo??s.look))
      cam.position.set(pos[0]+Math.sin(w)*sway,pos[1]+Math.sin(w*1.3+1)*sway,pos[2]+Math.sin(w*.8+2)*sway)
      cam.up.set(0,1,0); cam.lookAt(look[0],look[1],look[2]); if(s.roll)cam.rotateZ(s.roll*(1-e))
      cam.fov=s.fov+((s.fovTo??s.fov)-s.fov)*e; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    }
    return draw.call(gl,scene,cam)
  }
  window.__shot=(dt)=>{if(window.__cam)window.__cam.t+=dt}
})()`)
/** Lets the ride go on until something is true in the page. */
const until = async (p, test) => {
  for (let i = 0; i < 900; i++) { if (await p.ev(test)) return; await p.skip(1 / 30) }
  throw new Error(`Never happened: ${test}`)
}
const aim = (p, shot) => p.ev(`{const s=${JSON.stringify(shot)};s.t=0;window.__cam=s}`)
const show = (p, on) => p.ev(`document.documentElement.classList.toggle('bare',${!on})`)

const SHOTS = {
  /** Everything on the bike, in one ride: the tour from the plaza. */
  async ride() {
    const p = await open()
    await p.go(`${SITE}/ride/?debug&dpr=2`, '!!window.__ride&&__ride.view.drawn>20')
    await p.css(BARE.replaceAll('.ride-', '.bare .ride-').replaceAll('.guide', '.bare .guide') + '.ride-fps{display:none!important}' + BARE.replace('.ride-card,', '').replaceAll('.ride-', '.card .ride-').replaceAll('.guide', '.card .guide'))
    await camera(p)
    await show(p, false)
    await p.hold()
    // The last shot first: before the ride he sits on the bike, helmet off, and looks at you.
    await aim(p, { from: [1.6, 1.25, 3.9], to: [0.7, 1.3, 3.6], look: [0, 0.52, 0], lookTo: [0, 0.5, 0], fov: 46, for: 5 })
    await p.skip(0.5)
    await p.film(at('end'), 5)
    await p.ev(`document.querySelectorAll('.ride-intro .btn')[0].click()`)
    await p.skip(2)
    await aim(p, { from: [1.5, 0.55, 4.6], to: [0.55, 0.62, 2.9], look: [0, 0.95, 0], fov: 50, for: 2.2, ease: 0, roll: 0.05 })
    await p.film(at('hook'), 2.2)
    await aim(p, { from: [-9, 26, -26], to: [-1.5, 6.5, -10], look: [0, 6, 60], lookTo: [0, 2.5, 20], fov: 62, for: 2.2 })
    await p.film(at('city'), 2.2)
    // On to the first tower, and its card.
    await until(p, '!!document.querySelector(".ride-card")')
    await p.ev('window.__cam=null')
    await p.ev('document.documentElement.classList.replace("bare","card")')
    // Once the camera has come round to his face.
    await until(p, '__ride.view.lastCam==="meet"')
    await p.skip(1.2)
    await p.film(at('stop'), 2.2)
    await show(p, false)
    await until(p, '__ride.sim.visited.size===1&&__ride.sim.bike.speed>9')
    await aim(p, { from: [-3.6, 0.5, 1.8], to: [-3.1, 0.7, -0.6], look: [0, 1.5, 0.4], lookTo: [0, 1.7, 0.2], fov: 64, for: 2.4, ease: 0 })
    await p.film(at('side'), 2.4)
    return p
  },

  /** The main page: its opening, then a real run played on the beat. */
  async main() {
    const p = await open(PHONE)
    await p.go(`${SITE}/`, '!!document.querySelector(".backdrop.is-drawn")')
    await p.css('.nav{opacity:0!important}.hero{padding-bottom:200px!important}.hero__more,[class*=scroll]{opacity:0!important}.run__story>h3,.run__story>p,#skills .section__head{visibility:hidden}')
    await p.hold()
    await p.skip(2)
    await p.ev(`document.querySelector('.hero').classList.remove('is-in')`)
    await p.skip(0.1)
    await p.ev(`document.querySelector('.hero').classList.add('is-in')`)
    await p.film(at('hero'), 2.2)

    const y = (q, from) => p.ev(`document.querySelector('${q}').getBoundingClientRect().top+scrollY-${from}`)
    const scroll = (v) => p.ev(`scrollTo({top:${v},behavior:'instant'})`)
    const seek = (v) => p.ev(`{const i=document.querySelector('#run input[type=range]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${Math.round(v)});i.dispatchEvent(new Event('input',{bubbles:true}))}`)
    const command = await y('.run', 440)
    await scroll(command)
    await p.skip(1.2)
    const list = await y('.run__steps', 225)
    // Film second -> second of the run. Refusals land on 2, 2.5, 3, 3.5 and 4 s, the pass on 4.5 s.
    const beats = [[0, 0], [1.5, 146], [2, 257], [2.5, 357], [3, 435], [3.5, 529], [4, 646], [4.5, 747], [5.7, 1065], [9, 1065]]
    await p.film(at('run'), 6.2, async (i, t) => {
      const k = beats.findIndex((b) => t < b[0])
      const [a, b] = [beats[k - 1], beats[k]]
      await seek(a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]) + 0.5)
      const e = Math.min(1, Math.max(0, (t - 1.25) / 0.6))
      await scroll(command + (list - command) * e * e * (3 - 2 * e))
    })

    await scroll(await y('.skills', 300))
    await p.skip(3)
    await p.film(at('skills'), 2.2)
    return p
  },

  /** The 3D portrait answers a typed question. */
  async me() {
    const p = await open(PHONE)
    await p.go(`${SITE}/me/`, '!document.querySelector("#boot")&&!!document.querySelector("canvas")')
    await p.hold()
    await p.skip(5)
    const q = 'Do you know RAG?'
    await p.film(at('me'), 3.2, async (i) => {
      const n = Math.min(q.length, Math.floor(i / 1.5))
      if (n > 0 && i < 27) await p.ev(`{const i=document.querySelector('#me-ask');i.focus({preventScroll:true});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(q)}.slice(0,${n}));i.dispatchEvent(new Event('input',{bubbles:true}))}`)
      if (i === 28) await p.ev(`document.querySelector('.me-ask__send').click()`)
    })
    return p
  },

  /** Web Explorer: a run off the roof and a swing. */
  async game() {
    const p = await open(PHONE)
    const button = (t) => `[...document.querySelectorAll('.screen button')].find(b=>b.textContent==='${t}')`
    await p.go(`${SITE}/?play`, `!!${button('Start')}`)
    await p.css('.game__nolock,.toasts,[class*=toast],[class*=hint]{display:none!important}')
    await p.hold()
    await p.ev(`${button('Start')}.click()`)
    await p.skip(0.6)
    const key = (type, code) => p.ev(`window.dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',key:'${code}',bubbles:true}))`)
    const keys = { 0: ['keydown', 'KeyW'], 14: ['keydown', 'Space'], 18: ['keyup', 'Space'], 24: ['keydown', 'KeyE'], 62: ['keyup', 'KeyE'], 74: ['keydown', 'KeyE'], 118: ['keyup', 'KeyE'], 130: ['keydown', 'KeyE'] }
    await p.film(at('game'), 3.2, async (i) => { if (keys[i]) await key(...keys[i]) })
    return p
  },
}

for (const name of only.length ? only : Object.keys(SHOTS)) {
  const t = Date.now()
  const p = await SHOTS[name]().catch((e) => {
    console.log(`${name}: ${e.message}`)
    process.exit(1)
  })
  if (p.logs.length) console.log(name, p.logs.slice(0, 3))
  await p.close()
  console.log(`${name}: filmed in ${Math.round((Date.now() - t) / 1000)} s`)
}
process.exit(0)
