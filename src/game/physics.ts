import * as THREE from 'three'
import type { Building } from '../scene/cityLayout'
import type { Vehicle } from './carSim'
import type { Anchor, Box, Level } from './level'

export const GRAVITY = 32
const RUN = 11
const SPRINT = 17
const JUMP = 14.5
const GROUND_ACCEL = 70
const AIR_ACCEL = 16
const SWING_PUMP = 12
/** Grounded web attach: horizontal push toward the anchor, and upward speed. */
const LAUNCH_PUSH = 11
const LAUNCH_UP = 9
/** Aimed webs stick at least this far above the player when the facade allows. */
const SWING_MIN_HEIGHT = 9
/** Wall climbing speed (Shift climbs faster). */
const CLIMB = 7.5
const CLIMB_FAST = 13
/** Wall jump: push away from the wall, and up. */
const WALL_JUMP_OUT = 9
const WALL_JUMP_UP = 12.5
/** How directly the stick must point into a wall to grab it (0 to 1). */
const GRAB_INTO = 0.35
const MAX_SPEED = 62
export const RADIUS = 0.45
export const HEIGHT = 1.8
/** Rope attaches at the chest. */
export const CHEST = 1.35
const STEP = 1 / 120

export interface Player {
  pos: THREE.Vector3
  vel: THREE.Vector3
  grounded: boolean
  airTime: number
  attached: boolean
  anchor: THREE.Vector3
  /** Building the web is stuck to. */
  anchorBox: Box | null
  ropeLen: number
  facing: number
  dashCooldown: number
  /** While > 0 the player is vaulting onto a ledge: walls do not stop them. */
  vaultTime: number
  support: Building | null
  /** The wall being climbed, or null. */
  wall: Wall | null
  /** Seconds before a wall can be grabbed again (after leaping off one). */
  wallCooldown: number
  /** Which way "right" on the stick moves along the wall, as seen from the camera. */
  wallSide: 1 | -1
  /** The vehicle being ridden. While set, `vel` is measured on board it. */
  carrier: Vehicle | null
}

/** A building face: nx, nz is its outward normal (one of them is 0). */
export interface Wall {
  box: Box
  nx: number
  nz: number
}

export interface StepInput {
  /** x: right, y: forward, length <= 1. */
  move: { x: number; y: number }
  camYaw: number
  jump: boolean
  zipHeld: boolean
  zipPressed: boolean
}

export interface StepEvents {
  landedOn: Building | null
  jumped: boolean
  dashed: boolean
  /** Landed on a vehicle's roof or bonnet. */
  boarded: boolean
  /** Pushed aside by a moving vehicle. */
  bumped: boolean
}

export function createPlayer(spawn: THREE.Vector3): Player {
  return {
    pos: spawn.clone(),
    vel: new THREE.Vector3(),
    grounded: true,
    airTime: 0,
    attached: false,
    anchor: new THREE.Vector3(),
    anchorBox: null,
    ropeLen: 0,
    facing: Math.PI / 4,
    dashCooldown: 0,
    vaultTime: 0,
    support: null,
    wall: null,
    wallCooldown: 0,
    wallSide: 1,
    carrier: null,
  }
}

export function resetPlayer(p: Player, spawn: THREE.Vector3) {
  p.pos.copy(spawn)
  p.vel.set(0, 0, 0)
  p.grounded = true
  p.airTime = 0
  p.attached = false
  p.anchorBox = null
  p.dashCooldown = 0
  p.vaultTime = 0
  p.facing = Math.PI / 4
  p.support = null
  p.wall = null
  p.wallCooldown = 0
  p.wallSide = 1
  p.carrier = null
}

const tmp = {
  fwd: new THREE.Vector3(),
  right: new THREE.Vector3(),
  wish: new THREE.Vector3(),
  chest: new THREE.Vector3(),
  d: new THREE.Vector3(),
}

export function cameraForward(yaw: number, out = new THREE.Vector3()) {
  return out.set(-Math.sin(yaw), 0, -Math.cos(yaw))
}

export function step(p: Player, input: StepInput, level: Level, frameDt: number): StepEvents {
  const events: StepEvents = { landedOn: null, jumped: false, dashed: false, boarded: false, bumped: false }
  const { fwd, right, wish } = tmp
  cameraForward(input.camYaw, fwd)
  right.set(Math.cos(input.camYaw), 0, -Math.sin(input.camYaw))
  wish.set(0, 0, 0).addScaledVector(fwd, input.move.y).addScaledVector(right, input.move.x)
  if (wish.lengthSq() > 1) wish.normalize()

  // A web pulls the player off the vehicle they stand on.
  if (p.carrier && !p.grounded) leave(p)

  // One-shot actions happen once per frame, before integration.
  if (input.jump) {
    if (p.wall) {
      wallJump(p, wish)
      events.jumped = true
    } else if (p.attached && p.anchorBox && p.anchorBox.top - p.pos.y < 8) {
      vault(p, p.anchorBox)
      events.jumped = true
    } else if (p.attached) {
      p.attached = false
      p.vel.y = Math.max(p.vel.y, 0) + 9
      p.vel.addScaledVector(fwd, 3)
      events.jumped = true
    } else if (p.grounded || p.airTime < 0.12) {
      if (p.carrier) leave(p)
      p.vel.y = JUMP
      p.grounded = false
      p.airTime = 1
      events.jumped = true
    }
  }
  if (input.zipPressed && !p.attached && !p.grounded && !p.wall && p.dashCooldown <= 0) {
    const dir = wish.lengthSq() > 0.01 ? wish.clone().normalize() : fwd.clone()
    p.vel.x += dir.x * 18
    p.vel.z += dir.z * 18
    p.vel.y = Math.max(p.vel.y, 4)
    p.dashCooldown = 1.1
    events.dashed = true
  }

  let remaining = Math.min(frameDt, 0.1)
  while (remaining > 1e-6) {
    const dt = Math.min(STEP, remaining)
    remaining -= dt
    substep(p, input, level, dt, events)
  }
  p.dashCooldown = Math.max(0, p.dashCooldown - frameDt)
  p.vaultTime = Math.max(0, p.vaultTime - frameDt)
  p.wallCooldown = Math.max(0, p.wallCooldown - frameDt)

  // Face the direction of travel, or the wall while climbing.
  const hs = Math.hypot(p.vel.x, p.vel.z)
  const target = p.wall ? Math.atan2(-p.wall.nx, -p.wall.nz) : hs > 0.6 ? Math.atan2(p.vel.x, p.vel.z) : null
  if (target !== null) {
    let diff = target - p.facing
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    p.facing += diff * (1 - Math.exp(-frameDt * (p.wall ? 14 : 12)))
  }
  return events
}

function substep(p: Player, input: StepInput, level: Level, dt: number, events: StepEvents) {
  if (p.wall) {
    climb(p, input, level, dt)
    return
  }
  const { wish } = tmp
  const sprint = input.zipHeld && p.grounded
  const speed = sprint ? SPRINT : RUN

  if (p.grounded) {
    const tx = wish.x * speed
    const tz = wish.z * speed
    const k = Math.min(1, (GROUND_ACCEL * dt) / Math.max(0.001, Math.hypot(tx - p.vel.x, tz - p.vel.z)))
    p.vel.x += (tx - p.vel.x) * k
    p.vel.z += (tz - p.vel.z) * k
  } else if (p.attached) {
    p.vel.addScaledVector(wish, SWING_PUMP * dt)
  } else {
    // Air control that steers without endlessly accelerating.
    const hs = Math.hypot(p.vel.x, p.vel.z)
    const along = p.vel.x * wish.x + p.vel.z * wish.z
    if (hs < RUN || along < hs * 0.7) p.vel.addScaledVector(wish, AIR_ACCEL * dt)
    p.vel.x *= 1 - 0.15 * dt
    p.vel.z *= 1 - 0.15 * dt
  }

  p.vel.y -= GRAVITY * dt

  if (p.attached) {
    if (input.zipHeld && p.ropeLen <= 2.6 && p.anchorBox && p.anchor.y >= p.anchorBox.top - 1.5) {
      vault(p, p.anchorBox)
      return
    }
    if (input.zipHeld) {
      p.ropeLen = Math.max(2.5, p.ropeLen - 30 * dt)
      tmp.d.subVectors(p.anchor, tmp.chest.copy(p.pos).setY(p.pos.y + CHEST)).normalize()
      p.vel.addScaledVector(tmp.d, 26 * dt)
    }
    // Keep the lowest point of the swing off the street.
    const maxLen = p.anchor.y - 2.2
    if (p.ropeLen > maxLen) p.ropeLen = Math.max(maxLen, p.ropeLen - 16 * dt)
  }

  const speedAll = p.vel.length()
  if (speedAll > MAX_SPEED) p.vel.multiplyScalar(MAX_SPEED / speedAll)

  const prevY = p.pos.y
  p.pos.addScaledVector(p.vel, dt)

  if (p.attached) {
    const chest = tmp.chest.copy(p.pos).setY(p.pos.y + CHEST)
    const d = tmp.d.subVectors(chest, p.anchor)
    const len = d.length()
    if (len > p.ropeLen && len > 1e-4) {
      d.divideScalar(len)
      chest.copy(p.anchor).addScaledVector(d, p.ropeLen)
      p.pos.copy(chest).setY(chest.y - CHEST)
      const vr = p.vel.dot(d)
      if (vr > 0) p.vel.addScaledVector(d, -vr)
    }
  }

  // Collisions.
  const riding = p.carrier
  p.carrier = null
  p.grounded = false
  p.support = null
  let wallHit: Wall | null = null
  for (const box of level.boxes) wallHit = collide(p, box, prevY) ?? wallHit
  for (const v of level.vehicles) collideVehicle(p, v, prevY, riding === v, events)
  if (p.pos.y <= 0) {
    p.pos.y = 0
    if (p.vel.y < 0) p.vel.y = 0
    p.grounded = true
  }
  if (riding !== p.carrier) {
    // Speed is measured on board a vehicle, and in the street everywhere else.
    if (riding) addSpeed(p, riding, 1)
    if (p.carrier) {
      addSpeed(p, p.carrier, -1)
      if (!riding) events.boarded = true
    }
  }
  clampToBounds(p, level)

  // Pushing into a wall grabs it.
  if (wallHit && tryGrab(p, wallHit, input)) return

  if (p.grounded) {
    if (p.airTime > 0.25 && p.support) events.landedOn = p.support
    p.airTime = 0
  } else {
    p.airTime += dt
  }
}

function clampToBounds(p: Player, level: Level) {
  const bnd = level.bounds
  if (p.pos.x < bnd.minX) {
    p.pos.x = bnd.minX
    p.vel.x = Math.max(0, p.vel.x)
  } else if (p.pos.x > bnd.maxX) {
    p.pos.x = bnd.maxX
    p.vel.x = Math.min(0, p.vel.x)
  }
  if (p.pos.z < bnd.minZ) {
    p.pos.z = bnd.minZ
    p.vel.z = Math.max(0, p.vel.z)
  } else if (p.pos.z > bnd.maxZ) {
    p.pos.z = bnd.maxZ
    p.vel.z = Math.min(0, p.vel.z)
  }
}

// Vehicles -----------------------------------------------------------------

function addSpeed(p: Player, v: Vehicle, k: number) {
  p.vel.x += Math.sin(v.heading) * v.speed * k
  p.vel.z += Math.cos(v.heading) * v.speed * k
}

/** Step off a vehicle, keeping its speed. */
function leave(p: Player) {
  if (!p.carrier) return
  addSpeed(p, p.carrier, 1)
  p.carrier = null
}

/** Carries the player along with the vehicle they stand on. Call after the traffic has moved. Returns the turn. */
export function ride(p: Player) {
  const v = p.carrier
  if (!v) return 0
  // Where they stood on it before it moved, turned with it.
  const rx = p.pos.x - (v.x - v.dx)
  const rz = p.pos.z - (v.z - v.dz)
  const c = Math.cos(v.dh)
  const s = Math.sin(v.dh)
  p.pos.x = v.x + rx * c + rz * s
  p.pos.z = v.z - rx * s + rz * c
  p.facing += v.dh
  return v.dh
}

/** Stand on a vehicle's roof or bonnet, or be pushed out of its side. */
function collideVehicle(p: Player, v: Vehicle, prevY: number, riding: boolean, events: StepEvents) {
  const rx = p.pos.x - v.x
  const rz = p.pos.z - v.z
  const reach = v.spec.long / 2 + RADIUS
  if (rx * rx + rz * rz > (reach + 1) * (reach + 1) || p.pos.y >= v.spec.tall + 0.1) return
  const fx = Math.sin(v.heading)
  const fz = Math.cos(v.heading)
  // Its own axes: z forward, x to its left.
  const z = rx * fx + rz * fz
  const x = rx * fz - rz * fx
  const foot = RADIUS * 0.5
  const hx = v.spec.half
  if (Math.abs(x) < hx + foot) {
    let top = -1
    for (const [from, to, h] of v.spec.decks) if (z > from - foot && z < to + foot && h > top && (prevY >= h - 0.12 || (riding && h - prevY < 0.75))) top = h
    if (top >= 0 && p.pos.y <= top + 0.001 && p.vel.y <= 0.01) {
      p.pos.y = top
      p.vel.y = 0
      p.grounded = true
      p.carrier = v
      return
    }
  }
  // How high the body is beside the player: they pass over the bonnet, not through the cabin.
  let wall = 0
  for (const [from, to, h] of v.spec.decks) if (z > from - RADIUS && z < to + RADIUS) wall = Math.max(wall, h)
  if (p.pos.y >= wall - 0.12) return
  const ox = hx + RADIUS - Math.abs(x)
  const oz = reach - Math.abs(z)
  if (ox <= 0 || oz <= 0) return
  let nx: number
  let nz: number
  let deep: number
  if (ox < oz) {
    const side = x < 0 ? -1 : 1
    nx = fz * side
    nz = -fx * side
    deep = ox
  } else {
    const side = z < 0 ? -1 : 1
    nx = fx * side
    nz = fz * side
    deep = oz
  }
  p.pos.x += nx * deep
  p.pos.z += nz * deep
  const push = (nx * fx + nz * fz) * v.speed
  const into = p.vel.x * nx + p.vel.z * nz - push
  if (into < 0) {
    p.vel.x -= nx * into
    p.vel.z -= nz * into
  }
  if (push > 3) {
    // Caught by a moving vehicle: tossed clear, never hurt.
    p.vel.x += nx * 3
    p.vel.z += nz * 3
    p.vel.y = Math.max(p.vel.y, 6)
    p.airTime = 1
    events.bumped = true
  }
}

/** Resolves overlap with one building. Returns the face hit when it was a side hit. */
function collide(p: Player, box: Box, prevY: number): Wall | null {
  const ox = Math.min(p.pos.x + RADIUS, box.maxX) - Math.max(p.pos.x - RADIUS, box.minX)
  if (ox <= 0) return null
  const oz = Math.min(p.pos.z + RADIUS, box.maxZ) - Math.max(p.pos.z - RADIUS, box.minZ)
  if (oz <= 0) return null
  if (p.pos.y >= box.top) return null
  if (prevY >= box.top - 0.06 && p.vel.y <= 0.01) {
    p.pos.y = box.top
    p.vel.y = 0
    p.grounded = true
    p.support = box.b
    return null
  }
  // Side hit: push out along the shallower axis and kill that velocity
  // (except mid-vault, where the player is rising past the ledge).
  if (ox < oz) {
    const nx = p.pos.x < (box.minX + box.maxX) / 2 ? -1 : 1
    p.pos.x += nx * ox
    if (p.vaultTime <= 0) p.vel.x = 0
    return { box, nx, nz: 0 }
  }
  const nz = p.pos.z < (box.minZ + box.maxZ) / 2 ? -1 : 1
  p.pos.z += nz * oz
  if (p.vaultTime <= 0) p.vel.z = 0
  return { box, nx: 0, nz }
}

// Wall climbing ------------------------------------------------------------

/** Grab the wall the stick pushes into (or step over it when the roof is close). */
function tryGrab(p: Player, hit: Wall, input: StepInput) {
  if (p.wallCooldown > 0 || p.vaultTime > 0) return false
  // Zipping up a web ends in a vault over the ledge: let it.
  if (p.attached && input.zipHeld) return false
  const { wish } = tmp
  if (-(wish.x * hit.nx + wish.z * hit.nz) < GRAB_INTO) return false
  const above = hit.box.top - p.pos.y
  if (above <= 0) return false
  if (above < CHEST + 0.3) {
    vault(p, hit.box)
    return true
  }
  p.attached = false
  p.wall = { box: hit.box, nx: hit.nx, nz: hit.nz }
  p.carrier = null
  p.grounded = false
  p.support = null
  p.airTime = 0
  p.vel.set(0, 0, 0)
  return true
}

/**
 * Moves a climbing player over the face. Up and down on the stick climb, left
 * and right move along the wall ("right" as seen from the camera), and the
 * player rounds corners, climbs over the top and steps off at the street.
 */
function climb(p: Player, input: StepInput, level: Level, dt: number) {
  const w = p.wall!
  const box = w.box
  // Tangent pointing to the right of a player who faces the wall.
  const tx = w.nz
  const tz = -w.nx
  const align = Math.cos(input.camYaw) * tx - Math.sin(input.camYaw) * tz
  // Hysteresis, so the direction does not flip while the camera looks along the wall.
  if (Math.abs(align) > 0.3) p.wallSide = align > 0 ? 1 : -1
  const speed = input.zipHeld ? CLIMB_FAST : CLIMB
  const up = input.move.y * speed
  const along = input.move.x * p.wallSide * speed
  p.vel.set(tx * along, up, tz * along)
  p.pos.addScaledVector(p.vel, dt)
  p.grounded = false
  p.support = null
  p.airTime = 0

  // Chest above the roof line: climb over onto the roof.
  if (up > 0 && p.pos.y + CHEST >= box.top - 0.1) {
    vault(p, box)
    return
  }
  // At the street: stand there, and pulling down walks away from the wall.
  if (p.pos.y <= 0) {
    p.pos.y = 0
    if (input.move.y < -0.3) {
      p.wall = null
      p.grounded = true
      p.pos.x += w.nx * 0.05
      p.pos.z += w.nz * 0.05
      return
    }
  }
  // Round the corners onto the neighbouring face.
  if (w.nx !== 0) {
    if (p.pos.z > box.maxZ) turnCorner(p, 0, 1)
    else if (p.pos.z < box.minZ) turnCorner(p, 0, -1)
  } else if (p.pos.x > box.maxX) turnCorner(p, 1, 0)
  else if (p.pos.x < box.minX) turnCorner(p, -1, 0)
  // Stay pressed against the face.
  const face = p.wall!
  if (face.nx !== 0) p.pos.x = (face.nx > 0 ? box.maxX : box.minX) + face.nx * RADIUS
  else p.pos.z = (face.nz > 0 ? box.maxZ : box.minZ) + face.nz * RADIUS
  // Other buildings and the city edge still block the way.
  for (const other of level.boxes) if (other !== box) collide(p, other, p.pos.y)
  clampToBounds(p, level)
  if (p.grounded) p.wall = null
}

/** Continue onto the next face round the corner, at the same height. */
function turnCorner(p: Player, nx: number, nz: number) {
  const w = p.wall!
  const box = w.box
  if (nx !== 0) {
    p.pos.x = nx > 0 ? box.maxX + RADIUS : box.minX - RADIUS
    p.pos.z = w.nz > 0 ? box.maxZ - 0.05 : box.minZ + 0.05
  } else {
    p.pos.z = nz > 0 ? box.maxZ + RADIUS : box.minZ - RADIUS
    p.pos.x = w.nx > 0 ? box.maxX - 0.05 : box.minX + 0.05
  }
  p.wall = { box, nx, nz }
}

/** Leap off the wall: out and up, keeping the sideways part of the stick. */
function wallJump(p: Player, wish: THREE.Vector3) {
  const w = p.wall!
  const along = wish.x * w.nz - wish.z * w.nx
  p.wall = null
  p.wallCooldown = 0.35
  p.vel.set(w.nx * WALL_JUMP_OUT + w.nz * along * 5, WALL_JUMP_UP, w.nz * WALL_JUMP_OUT - w.nx * along * 5)
  p.grounded = false
  p.airTime = 1
}

/** Slab test against every building. Returns distance along the ray, or Infinity. */
export function raycastBoxes(level: Level, origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, out?: THREE.Vector3) {
  return raycastHit(level, origin, dir, maxDist, out).t
}

export function raycastHit(level: Level, origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, out?: THREE.Vector3) {
  let best = Infinity
  let bestBox: Box | null = null
  for (const b of level.boxes) {
    let tmin = 0
    let tmax = maxDist
    const axes: [number, number, number, number][] = [
      [origin.x, dir.x, b.minX, b.maxX],
      [origin.y, dir.y, 0, b.top],
      [origin.z, dir.z, b.minZ, b.maxZ],
    ]
    let hit = true
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-8) {
        if (o < lo || o > hi) {
          hit = false
          break
        }
      } else {
        let t1 = (lo - o) / d
        let t2 = (hi - o) / d
        if (t1 > t2) [t1, t2] = [t2, t1]
        tmin = Math.max(tmin, t1)
        tmax = Math.min(tmax, t2)
        if (tmin > tmax) {
          hit = false
          break
        }
      }
    }
    if (hit && tmin < best) {
      best = tmin
      bestBox = b
    }
  }
  if (out && best < Infinity) out.copy(origin).addScaledVector(dir, best)
  return { t: best, box: bestBox }
}

const aimTmp = { hit: new THREE.Vector3(), chest: new THREE.Vector3(), v: new THREE.Vector3(), fh: new THREE.Vector3() }

/** Auto-aim passes: [min height above the player, min alignment with the aim direction]. */
const AIM_PASSES: [number, number][] = [
  [3.5, 0.2], // well above and ahead: ideal for swinging
  [0.3, 0.2], // level ledges ahead, to zip to
  [2, -1], // anything above, in any direction, so a web almost never misses
]

/**
 * Where a web would stick: first the building under the reticle, otherwise
 * the best rooftop corner ahead and above (auto-aim, used heavily on touch).
 */
export function findAnchor(
  level: Level,
  p: Player,
  camPos: THREE.Vector3,
  camDir: THREE.Vector3,
  camYaw: number,
  allowAuto = true,
): Anchor | null {
  const chest = aimTmp.chest.copy(p.pos).setY(p.pos.y + CHEST)
  const hit = raycastHit(level, camPos, camDir, 100, aimTmp.hit)
  if (hit.box) {
    const d = aimTmp.hit.distanceTo(chest)
    if (aimTmp.hit.y > p.pos.y + 1 && d > 2.5 && d < 85) {
      // A web stuck barely above the player gives a weak arc. Slide the point
      // up the same facade (capped at the roof) so the rope has room to swing.
      const want = Math.min(hit.box.top - 0.4, p.pos.y + SWING_MIN_HEIGHT)
      if (want > aimTmp.hit.y) aimTmp.hit.y = want
      return { pos: aimTmp.hit.clone(), box: hit.box }
    }
  }
  if (!allowAuto) return null
  const fh = cameraForward(camYaw, aimTmp.fh)
  // At speed, lean the search toward the direction of travel: the camera lags behind it.
  const hs = Math.hypot(p.vel.x, p.vel.z)
  if (hs > 4) {
    const k = Math.min(0.4, (hs - 4) / 25)
    fh.set(fh.x * (1 - k) + (p.vel.x / hs) * k, 0, fh.z * (1 - k) + (p.vel.z / hs) * k).normalize()
  }
  for (const [minHeight, minAlign] of AIM_PASSES) {
    let best: Anchor | null = null
    let bestScore = -Infinity
    for (const a of level.anchors) {
      const v = aimTmp.v.subVectors(a.pos, chest)
      const dist = v.length()
      if (dist < 5 || dist > 70) continue
      const height = a.pos.y - p.pos.y
      if (height < minHeight) continue
      if (a.box === p.anchorBox && p.attached) continue
      const hl = Math.hypot(v.x, v.z) || 1
      const align = (v.x * fh.x + v.z * fh.z) / hl
      if (align < minAlign) continue
      const score = align * 1.6 + Math.min(height / 20, 1) - Math.abs(dist - 24) / 40
      if (score > bestScore) {
        bestScore = score
        best = a
      }
    }
    if (best) return { pos: best.pos.clone(), box: best.box }
  }
  return null
}

export function attach(p: Player, anchor: Anchor) {
  p.attached = true
  p.anchor.copy(anchor.pos)
  p.anchorBox = anchor.box
  const chest = tmp.chest.copy(p.pos).setY(p.pos.y + CHEST)
  p.ropeLen = Math.max(3, chest.distanceTo(anchor.pos) * 0.97)
  if (p.wall) {
    // Webbing off a wall: kick away from it so the swing starts clear of the facade.
    p.vel.set(p.wall.nx * 6, 4, p.wall.nz * 6)
    p.wall = null
    p.wallCooldown = 0.3
  } else if (p.grounded) {
    leave(p)
    // Web launch: a grounded attach throws the player toward the anchor so the
    // swing starts at once, instead of a hop in place back onto the roof.
    const dx = anchor.pos.x - p.pos.x
    const dz = anchor.pos.z - p.pos.z
    const h = Math.hypot(dx, dz) || 1
    const push = Math.min(LAUNCH_PUSH, h * 0.8)
    p.vel.x += (dx / h) * push
    p.vel.z += (dz / h) * push
    p.vel.y = Math.max(p.vel.y, LAUNCH_UP)
    p.grounded = false
  }
}

/** Hop up and over a ledge onto the roof of `box`. */
export function vault(p: Player, box: Box) {
  p.attached = false
  p.wall = null
  p.carrier = null
  const rise = Math.max(0.6, box.top + 1 - p.pos.y)
  p.vel.y = Math.sqrt(2 * GRAVITY * rise)
  const cx = (box.minX + box.maxX) / 2 - p.pos.x
  const cz = (box.minZ + box.maxZ) / 2 - p.pos.z
  const len = Math.hypot(cx, cz) || 1
  p.vel.x = (cx / len) * 6
  p.vel.z = (cz / len) * 6
  p.vaultTime = Math.max(0.35, p.vel.y / GRAVITY + 0.1)
}

export function detach(p: Player, camYaw: number) {
  if (!p.attached) return
  p.attached = false
  const hs = Math.hypot(p.vel.x, p.vel.z)
  if (hs > 8) {
    p.vel.y += 4
    p.vel.addScaledVector(cameraForward(camYaw, tmp.fwd), 2)
  }
}

/** Height of whatever is directly below (roof or street). */
export function groundBelow(level: Level, x: number, z: number, y: number) {
  let h = 0
  for (const b of level.boxes) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.top <= y + 0.1 && b.top > h) h = b.top
  }
  for (const v of level.vehicles) {
    const rx = x - v.x
    const rz = z - v.z
    if (Math.abs(rx) > 5 || Math.abs(rz) > 5) continue
    const fx = Math.sin(v.heading)
    const fz = Math.cos(v.heading)
    const along = rx * fx + rz * fz
    if (Math.abs(rx * fz - rz * fx) > v.spec.half) continue
    for (const [from, to, top] of v.spec.decks) if (along >= from && along <= to && top <= y + 0.1 && top > h) h = top
  }
  return h
}
