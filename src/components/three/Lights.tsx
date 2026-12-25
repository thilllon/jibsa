import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, Object3D, Vector3 } from 'three'
import { pickRealLights, sunState, type LampInput } from './lighting.ts'

/**
 * 해·하늘·실내 조명.
 * 점광원 수가 바뀌면 모든 재질 셰이더가 다시 컴파일되므로, 개수가 고정된 풀(pool)을 두고 세기·위치만 바꾼다.
 */

export interface Lamp extends LampInput {
  color: string
}

const MAX_REAL = 12

export function Lights({
  minute,
  lamps,
  center,
  radius,
  shadows,
}: {
  minute: number
  lamps: Lamp[]
  center: [number, number, number]
  radius: number
  shadows: boolean
}) {
  const sun = useMemo(() => sunState(minute), [minute])
  const scene = useThree((s) => s.scene)
  const target = useMemo(() => new Object3D(), [])

  useEffect(() => {
    scene.background = new Color(sun.sky)
  }, [scene, sun.sky])

  useEffect(() => {
    target.position.set(center[0], 0, center[2])
    target.updateMatrixWorld()
  }, [target, center])

  const dist = radius + 12
  const sunPos: [number, number, number] = [center[0] + sun.dir[0] * dist, Math.max(0.5, sun.dir[1] * dist), center[2] + sun.dir[2] * dist]
  const day = sun.daylight
  const sunUp = sun.dir[1] > 0.02

  return (
    <>
      <primitive object={target} />
      <ambientLight intensity={0.08 + 0.32 * day} color={day > 0.2 ? '#ffffff' : '#9fb0d0'} />
      <hemisphereLight color="#dfe9f3" groundColor="#b8a68c" intensity={0.1 + 0.75 * day} />
      <directionalLight
        position={sunPos}
        target={target}
        color={sun.color}
        intensity={sunUp ? 2.6 * day : 0}
        // 그림자 켬/끔을 시각에 따라 바꾸면 셰이더를 다시 컴파일하므로 고정
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-radius - 2}
        shadow-camera-right={radius + 2}
        shadow-camera-top={radius + 2}
        shadow-camera-bottom={-radius - 2}
        shadow-camera-near={0.5}
        shadow-camera-far={dist * 2 + 10}
      />
      {/* 달빛: 광원 수를 고정하려고 늘 두고 세기만 바꾼다 */}
      <directionalLight position={[center[0] - 10, 20, center[2] - 8]} intensity={sunUp ? 0 : 0.14} color="#9fb4e0" />
      <LampPool lamps={lamps} />
    </>
  )
}

/** 켜진 조명 중 카메라 초점에 가까운 것부터 MAX_REAL개에만 실제 점광원 */
function LampPool({ lamps }: { lamps: Lamp[] }) {
  const size = Math.min(MAX_REAL, lamps.length)
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const controls = useThree((s) => s.controls) as unknown as { target?: Vector3 } | null
  const last = useRef(0)
  const lampsRef = useRef(lamps)
  useEffect(() => {
    lampsRef.current = lamps
    last.current = -1 // 조명이 바뀌면 다음 프레임에 바로 다시 고른다
  }, [lamps])

  useFrame(({ clock, camera }) => {
    if (clock.elapsedTime - last.current < 0.4) return
    last.current = clock.elapsedTime
    const f = controls?.target ?? camera.position
    const next = pickRealLights(lampsRef.current, [f.x, f.y, f.z], MAX_REAL)
    setPicked((prev) => (sameSet(prev, next) ? prev : next))
  })

  const real = lamps.filter((l) => picked.has(l.id) && l.level > 0.02)
  if (!size) return null
  return (
    <>
      {Array.from({ length: size }, (_, i) => {
        const l = real[i]
        return <pointLight key={i} position={l ? l.pos : [0, -50, 0]} color={l?.color ?? '#ffffff'} intensity={l ? 1.2 + 4.2 * l.level : 0} distance={7} decay={2} />
      })}
    </>
  )
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false
  for (const x of a) if (!b.has(x)) return false
  return true
}
