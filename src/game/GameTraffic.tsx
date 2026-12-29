/** Draws the vehicles of `carSim.ts`, their shadows on the road and the light of their lamps. */
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { makeNightEnvironment } from '../ride/env'
import { createVehicleGround } from '../scene/vehicleGround'
import { createFleet, type VehicleKind } from '../scene/vehicles'
import { lightScene } from '../lib/capabilities'
import { ZONES } from './gameContent'
import type { GameRuntime } from './runtime'

export function GameTraffic({ rt }: { rt: GameRuntime }) {
  const { gl } = useThree()
  const kit = useMemo(() => {
    const cars = rt.level.vehicles
    const counts: Partial<Record<VehicleKind, number>> = {}
    for (const v of cars) counts[v.kind] = (counts[v.kind] ?? 0) + 1
    const env = makeNightEnvironment(gl)
    // The bus shows one of his real skill areas, not an invented route.
    const fleet = createFleet(counts, { env: env.texture, rich: !lightScene, board: ZONES[0]?.name ?? 'Web Explorer' })
    for (const v of cars) fleet.paint(v.kind, v.index, v.color)
    return { env, fleet, ground: createVehicleGround(cars) }
  }, [rt, gl])
  useEffect(
    () => () => {
      kit.env.dispose()
      kit.fleet.dispose()
      kit.ground.dispose()
    },
    [kit],
  )

  useFrame(({ camera }, dt) => {
    rt.level.vehicles.forEach((v, i) => {
      kit.fleet.place(v.kind, v.index, v.x, v.z, v.heading, v.spin, v.steer, (v.braking ? 1 : 0) + (v.indicating ? 2 : 0), v.dive)
      kit.ground.place(i, v.x, v.z, v.heading, v.braking)
    })
    kit.ground.update()
    kit.fleet.update(rt.status === 'playing' || rt.status === 'intro' ? Math.min(dt, 0.05) : 0, camera)
  })
  return (
    <>
      <primitive object={kit.fleet.group} />
      <primitive object={kit.ground.shadow} />
      <primitive object={kit.ground.glow} />
    </>
  )
}
