import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { MOUSE, TOUCH, Vector3, type Camera, type OrthographicCamera as OrthoCam } from 'three'
import type { Room, Vec2 } from '../../types.ts'
import { bounds, polygonCentroid } from '../../lib/util.ts'
import { moveWithCollision, type BlockSeg } from './walls.ts'
import { EYE_HEIGHT, S, useView, walkInput, type CameraMode } from './viewStore.ts'
import { applyWalkKey } from './walkKeys.ts'

/**
 * 카메라 세 가지: 돌하우스(궤도), 방 안(1인칭 걷기), 평면 위(정사영 위에서 보기).
 * 방 목록에서 고르면 그 방으로 부드럽게 날아간다.
 */

export interface HomeBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

interface OrbitLike {
  object: unknown
  target: Vector3
  update: () => void
  addEventListener: (t: 'start', fn: () => void) => void
  removeEventListener: (t: 'start', fn: () => void) => void
}

export function CameraRig({ mode, box, rooms, startRoom, segs }: { mode: CameraMode; box: HomeBox; rooms: Room[]; startRoom?: Room; segs: BlockSeg[] }) {
  const cx = ((box.minX + box.maxX) / 2) * S
  const cz = ((box.minY + box.maxY) / 2) * S
  const span = Math.max(box.maxX - box.minX, box.maxY - box.minY) * S
  if (mode === 'walk') return <WalkCam rooms={rooms} startRoom={startRoom} segs={segs} />
  if (mode === 'top') return <TopCam cx={cx} cz={cz} box={box} rooms={rooms} />
  return <DollhouseCam cx={cx} cz={cz} span={span} rooms={rooms} />
}

/** 방으로 날아가기: 목표 지점·카메라 위치·(정사영) 줌을 0.8초 동안 보간 */
function useFly(rooms: Room[], plan: (room: Room) => { target: Vector3; camera: Vector3; zoom?: number }) {
  const fly = useView((s) => s.fly)
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null
  const camera = useThree((s) => s.camera)
  const anim = useRef<{ t: number; from: { target: Vector3; camera: Vector3; zoom: number }; to: { target: Vector3; camera: Vector3; zoom?: number } } | null>(null)
  const seen = useRef(fly?.n ?? 0)

  useEffect(() => {
    if (!fly || fly.n === seen.current || !controls) return
    seen.current = fly.n
    const room = rooms.find((r) => r.id === fly.roomId)
    if (!room || room.points.length < 3) return
    anim.current = {
      t: 0,
      from: { target: controls.target.clone(), camera: camera.position.clone(), zoom: camera.zoom },
      to: plan(room),
    }
  }, [fly, controls, camera, rooms, plan])

  // 사용자가 직접 움직이면 날아가기를 멈춘다
  useEffect(() => {
    if (!controls) return
    const stop = () => (anim.current = null)
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame((_, dt) => {
    const a = anim.current
    if (!a || !controls) return
    a.t = Math.min(1, a.t + dt / 0.8)
    const k = a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2
    controls.target.lerpVectors(a.from.target, a.to.target, k)
    camera.position.lerpVectors(a.from.camera, a.to.camera, k)
    if (a.to.zoom) {
      camera.zoom = a.from.zoom + (a.to.zoom - a.from.zoom) * k
      camera.updateProjectionMatrix()
    }
    controls.update()
    if (a.t >= 1) anim.current = null
  })
}

function roomCenter(room: Room): Vector3 {
  const c = polygonCentroid(room.points)
  return new Vector3(c.x * S, 0, c.y * S)
}

/**
 * 카메라·컨트롤이 새로 만들어졌을 때 한 번만 시점을 잡는다.
 * makeDefault 카메라가 바뀌면 OrbitControls도 다시 만들어지므로, 컨트롤이 지금 카메라를 쥐고 있을 때까지 기다린다.
 */
function useInitView(init: (controls: OrbitLike, camera: Camera) => boolean) {
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null
  const camera = useThree((s) => s.camera)
  const done = useRef<unknown>(null)
  useEffect(() => {
    if (!controls || controls.object !== camera || done.current === controls) return
    if (init(controls, camera)) {
      done.current = controls
      controls.update()
    }
  })
}

function DollhouseCam({ cx, cz, span, rooms }: { cx: number; cz: number; span: number; rooms: Room[] }) {
  const ref = useRef<OrbitLike>(null)
  const camera = useThree((s) => s.camera)

  useInitView((controls, cam) => {
    if (!('isPerspectiveCamera' in cam)) return false
    controls.target.set(cx, 0, cz)
    cam.position.set(cx + span * 0.35, span * 0.95 + 2, cz + span * 0.85 + 1)
    return true
  })

  useFly(rooms, (room) => {
    const target = roomCenter(room)
    const b = bounds(room.points)
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY) * S
    // 지금 보는 방향을 유지한 채 거리만 방 크기에 맞춘다
    const dir = camera.position.clone().sub(ref.current?.target ?? target).normalize()
    if (dir.y < 0.45) dir.setY(0.45).normalize()
    return { target, camera: target.clone().add(dir.multiplyScalar(size * 1.35 + 2.2)) }
  })

  return (
    <>
      <PerspectiveCamera makeDefault fov={42} near={0.05} far={400} />
      <OrbitControls ref={ref as never} makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI * 0.48} minDistance={1.2} maxDistance={Math.max(20, span * 4)} />
    </>
  )
}

function TopCam({ cx, cz, box, rooms }: { cx: number; cz: number; box: HomeBox; rooms: Room[] }) {
  const ref = useRef<OrbitLike>(null)
  const cam = useRef<OrthoCam>(null)
  const size = useThree((s) => s.size)
  const fit = (w: number, d: number) => Math.max(4, Math.min(size.width / (w + 0.8), size.height / (d + 0.8)) * 0.9)

  useInitView((controls) => {
    const c = cam.current
    if (!c || controls.object !== c) return false
    controls.target.set(cx, 0, cz)
    // z를 아주 조금 비켜 두면 위에서 내려다볼 때 북쪽(평면 위)이 화면 위가 된다
    c.position.set(cx, 60, cz + 0.001)
    c.zoom = fit((box.maxX - box.minX) * S, (box.maxY - box.minY) * S)
    c.updateProjectionMatrix()
    return true
  })

  useFly(rooms, (room) => {
    const target = roomCenter(room)
    const b = bounds(room.points)
    return { target, camera: new Vector3(target.x, 60, target.z + 0.001), zoom: fit((b.maxX - b.minX) * S, (b.maxY - b.minY) * S) }
  })

  return (
    <>
      <OrthographicCamera ref={cam} makeDefault near={0.1} far={200} position={[cx, 60, cz + 0.001]} />
      <OrbitControls
        ref={ref as never}
        makeDefault
        enableRotate={false}
        screenSpacePanning
        enableDamping
        dampingFactor={0.15}
        minZoom={4}
        maxZoom={600}
        mouseButtons={{ LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
        touches={{ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN }}
      />
    </>
  )
}

/** 1인칭: WASD·방향키로 걷고 끌어서 둘러본다. 벽에 막히고 문으로 지나간다 */
function WalkCam({ rooms, startRoom, segs }: { rooms: Room[]; startRoom?: Room; segs: BlockSeg[] }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const fly = useView((s) => s.fly)
  const seen = useRef(fly?.n ?? 0)
  const pos = useRef<Vec2>(startRoom ? polygonCentroid(startRoom.points) : { x: 0, y: 0 })
  // 남쪽(+z, 보통 거실 창) 바라보며 시작
  const look = useRef({ yaw: Math.PI, pitch: -0.05 })
  const segsRef = useRef(segs)
  useEffect(() => {
    segsRef.current = segs
  }, [segs])

  useEffect(() => {
    if (!fly || fly.n === seen.current) return
    seen.current = fly.n
    const room = rooms.find((r) => r.id === fly.roomId)
    if (room && room.points.length >= 3) pos.current = polygonCentroid(room.points)
  }, [fly, rooms])

  // 끌어서 둘러보기
  useEffect(() => {
    const el = gl.domElement
    let drag: { x: number; y: number; id: number } | null = null
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return
      const k = e.pointerType === 'touch' ? 0.006 : 0.0045
      look.current.yaw += (e.clientX - drag.x) * k
      look.current.pitch = Math.max(-1.3, Math.min(1.3, look.current.pitch + (e.clientY - drag.y) * k))
      drag.x = e.clientX
      drag.y = e.clientY
    }
    const up = (e: PointerEvent) => {
      if (drag?.id === e.pointerId) drag = null
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    const prevTouch = el.style.touchAction
    el.style.touchAction = 'none'
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      el.style.touchAction = prevTouch
    }
  }, [gl])

  // 키보드 (입력창에 타이핑 중이면 무시)
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
    }
    const set = (e: KeyboardEvent, down: boolean) => {
      if (applyWalkKey(walkInput, e, down, typing(e))) e.preventDefault()
    }
    const kd = (e: KeyboardEvent) => set(e, true)
    const ku = (e: KeyboardEvent) => set(e, false)
    const blur = () => Object.assign(walkInput, { fwd: 0, back: 0, left: 0, right: 0, run: false })
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', blur)
      blur()
    }
  }, [])

  useFrame((_, dt) => {
    const { yaw, pitch } = look.current
    const f = walkInput.fwd - walkInput.back
    const r = walkInput.right - walkInput.left
    if (f || r) {
      const speed = (walkInput.run ? 340 : 170) * Math.min(dt, 0.05) // cm/s
      // 카메라 앞 = (-sin yaw, -cos yaw) (평면 x, y)
      const fx = -Math.sin(yaw)
      const fy = -Math.cos(yaw)
      const len = Math.hypot(f, r) || 1
      const to = {
        x: pos.current.x + ((fx * f + -fy * r) / len) * speed,
        y: pos.current.y + ((fy * f + fx * r) / len) * speed,
      }
      pos.current = moveWithCollision(pos.current, to, segsRef.current)
    }
    camera.position.set(pos.current.x * S, EYE_HEIGHT * S, pos.current.y * S)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  })

  return <PerspectiveCamera makeDefault fov={70} near={0.05} far={200} />
}
