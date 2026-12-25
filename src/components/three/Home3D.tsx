import { useMemo } from 'react'
import type { DeviceState, Home, Id, Spot } from '../../types.ts'
import { bounds } from '../../lib/util.ts'
import { chosenProduct } from '../../store.ts'
import { CameraRig } from './CameraRig.tsx'
import { SURFACE_CATEGORIES } from './colors.ts'
import { Floors, Slab } from './Floors.tsx'
import { colorTempToKelvin, kelvinToHex } from './lighting.ts'
import { Lights, type Lamp } from './Lights.tsx'
import { placeSpot } from './placement.ts'
import { Spots3D, type PlacedSpot } from './Spots3D.tsx'
import { blockingSegments, buildWalls } from './walls.ts'
import { Walls3D } from './Walls3D.tsx'
import { CUTAWAY_HEIGHT, S, type CameraMode, type LightMode } from './viewStore.ts'

/** Canvas 안의 장면 전체. 바깥(화면)에서 store 값을 받아 그리기만 한다 */
export function Home3D({
  home,
  mode,
  cutaway,
  labels,
  lightMode,
  minute,
  devices,
  selectedRoomId,
  selectedSpotId,
  shadows,
  onSelectSpot,
  onSelectRoom,
  onFly,
}: {
  home: Home
  mode: CameraMode
  cutaway: boolean
  labels: boolean
  lightMode: LightMode
  minute: number
  devices: DeviceState
  selectedRoomId?: Id
  selectedSpotId?: Id
  shadows: boolean
  onSelectSpot: (s: Spot) => void
  onSelectRoom: (id: Id) => void
  onFly: (id: Id) => void
}) {
  const { rooms, openings, spots } = home
  const walls = useMemo(() => buildWalls(rooms, openings), [rooms, openings])
  const segs = useMemo(() => blockingSegments(walls), [walls])
  const box = useMemo(() => {
    const pts = rooms.flatMap((r) => r.points)
    return pts.length ? bounds(pts) : { minX: 0, minY: 0, maxX: 100, maxY: 100 }
  }, [rooms])

  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms])

  // 배치는 기기 상태와 무관하니 따로 계산 (시뮬레이터가 돌 때 매 틱 다시 하지 않게)
  const placed = useMemo(
    () =>
      spots
        .filter((s) => !SURFACE_CATEGORIES.has(s.category))
        .map((spot) => {
          const room = roomById.get(spot.roomId)
          const product = chosenProduct(home, spot)
          return { spot, product, roomKind: room?.kind, placement: placeSpot(spot, product, room?.ceilingHeight ?? 230, walls) }
        }),
    // home.products: 사용자 제품이 바뀌면 다시
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spots, home.products, roomById, walls],
  )

  const { items, lamps } = useMemo(() => {
    const items: PlacedSpot[] = []
    const lamps: Lamp[] = []
    for (const p of placed) {
      const state = devices[p.spot.id]
      let glow: PlacedSpot['glow']
      if (p.spot.category === 'lighting') {
        const on = lightMode === 'on' ? true : lightMode === 'off' ? false : state?.onoff === true
        const bri = typeof state?.brightness === 'number' ? Math.max(0, Math.min(100, state.brightness)) / 100 : 1
        const level = on ? (lightMode === 'on' ? Math.max(0.6, bri) : bri) : 0
        const color = typeof state?.color === 'string' && /^#[0-9a-f]{6}$/i.test(state.color) ? state.color : kelvinToHex(colorTempToKelvin(state?.colorTemp, 3000))
        if (level > 0) glow = { color, level }
        const pl = p.placement
        const y = p.spot.mount === 'ceiling' ? pl.position[1] - 0.08 : pl.position[1] + pl.h * 0.85
        lamps.push({ id: p.spot.id, pos: [pl.position[0], y, pl.position[2]], level, color })
      }
      items.push({ ...p, state, glow })
    }
    return { items, lamps }
  }, [placed, devices, lightMode])

  const center: [number, number, number] = useMemo(() => [((box.minX + box.maxX) / 2) * S, 0, ((box.minY + box.maxY) / 2) * S], [box])
  const radius = (Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2) * S
  const cut = mode === 'dollhouse' && cutaway ? CUTAWAY_HEIGHT : Infinity
  const startRoom = roomById.get(selectedRoomId ?? '') ?? rooms.find((r) => r.kind === 'living') ?? rooms[0]

  return (
    <>
      <Lights minute={minute} lamps={lamps} center={center} radius={radius} shadows={shadows} />
      <Slab {...box} />
      <Floors home={home} selectedRoomId={selectedSpotId ? undefined : selectedRoomId} ceilings={mode === 'walk'} labels={labels && mode !== 'walk'} shadows={shadows} onSelect={onSelectRoom} onFly={onFly} />
      <Walls3D home={home} walls={walls} cut={cut} shadows={shadows} />
      <Spots3D items={items} selectedId={selectedSpotId} shadows={shadows} onSelect={onSelectSpot} />
      <CameraRig key={mode} mode={mode} box={box} rooms={rooms} startRoom={startRoom} segs={segs} />
    </>
  )
}
