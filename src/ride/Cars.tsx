/**
 * The ride's traffic, drawn with the same five vehicles as Web Explorer
 * (scene/vehicles.ts), their shadows on the road and the light of their lamps.
 */
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { createVehicleGround } from '../scene/vehicleGround'
import { createFleet, type VehicleKind } from '../scene/vehicles'
import { makeNightEnvironment } from './env'
import { ui } from './state'
import type { Car } from './traffic'

/**
 * The street lamps are too many to be real lights, so the vehicles work out the nearest ones for
 * themselves: 8 m up, 7 m either side of each road's middle, every 18 m but not at the crossings
 * (as in Street.tsx). Paint and glass also show each lamp as a highlight.
 */
const STREET = /* glsl */ `
vec3 streetLamp(vec3 to, vec3 n, vec3 v, float gloss, vec3 base) {
  float d2 = dot(to, to);
  vec3 l = to * inversesqrt(d2);
  float fall = 30.0 / (d2 + 12.0);
  float shine = pow(max(dot(n, normalize(l + v)), 0.0), 240.0) * gloss;
  return vec3(1.0, 0.84, 0.64) * (base * max(dot(n, l), 0.0) + shine * 2.2) * fall * l.y;
}
vec3 streetLight(vec3 p, vec3 n, vec3 v, float gloss, vec3 base) {
  vec3 sum = vec3(0.0);
  vec2 line = (floor(p.xz / 72.0) + 0.5) * 72.0;
  vec2 off = abs(p.xz - line);
  bool alongZ = off.x < off.y;
  float at = alongZ ? p.z : p.x;
  float mid = alongZ ? line.x : line.y;
  float first = floor(at / 18.0);
  for (int i = 0; i < 4; i++) {
    float k = first + float(i / 2);
    if (abs(mod(k, 4.0) - 2.0) < 0.5) continue;
    float side = mid + (i == 1 || i == 3 ? 7.0 : -7.0);
    vec3 lamp = alongZ ? vec3(side, 8.0, k * 18.0) : vec3(k * 18.0, 8.0, side);
    sum += streetLamp(lamp - p, n, v, gloss, base);
  }
  return sum;
}
`

export function Cars({ cars, board, lowPower }: { cars: Car[]; board: string; lowPower: boolean }) {
  const { gl } = useThree()
  const kit = useMemo(() => {
    const counts: Partial<Record<VehicleKind, number>> = {}
    for (const c of cars) counts[c.kind] = (counts[c.kind] ?? 0) + 1
    const env = makeNightEnvironment(gl)
    const fleet = createFleet(counts, { env: env.texture, rich: !lowPower, board, street: STREET })
    for (const c of cars) fleet.paint(c.kind, c.index, c.color)
    return { env, fleet, ground: createVehicleGround(cars) }
  }, [cars, board, lowPower, gl])
  useEffect(
    () => () => {
      kit.env.dispose()
      kit.fleet.dispose()
      kit.ground.dispose()
    },
    [kit],
  )

  useFrame(({ camera }, dt) => {
    cars.forEach((c, i) => {
      kit.fleet.place(c.kind, c.index, c.x, c.z, c.heading, c.spin, c.steer, (c.braking ? 1 : 0) + (c.indicating ? 2 : 0), c.dive)
      kit.ground.place(i, c.x, c.z, c.heading, c.braking)
    })
    kit.ground.update()
    kit.fleet.update(ui.get().phase === 'paused' ? 0 : Math.min(dt, 0.05), camera)
  })

  return (
    <>
      <primitive object={kit.fleet.group} />
      <primitive object={kit.ground.shadow} />
      <primitive object={kit.ground.glow} />
    </>
  )
}
