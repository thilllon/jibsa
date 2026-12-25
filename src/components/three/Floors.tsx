import { useMemo } from 'react'
import { DoubleSide, Shape, ShapeGeometry } from 'three'
import { ScreenLabel } from './ScreenLabel.tsx'
import type { ThreeEvent } from '@react-three/fiber'
import type { Home, Id, Room } from '../../types.ts'
import { cm2ToM2, polygonArea, polygonCentroid } from '../../lib/util.ts'
import { ceilingColor, floorColor } from './colors.ts'
import { polygonToShapePoints } from './walls.ts'
import { S } from './viewStore.ts'

/** 바닥·천장·방 이름표 */

function useShapeGeometry(room: Room): ShapeGeometry | null {
  const key = room.points.map((p) => `${p.x},${p.y}`).join(';')
  return useMemo(() => {
    if (room.points.length < 3) return null
    const pts = polygonToShapePoints(room.points, S)
    const shape = new Shape()
    pts.forEach((p, i) => (i ? shape.lineTo(p.x, p.y) : shape.moveTo(p.x, p.y)))
    shape.closePath()
    return new ShapeGeometry(shape)
    // key가 점 목록을 대신한다 (같은 모양이면 다시 만들지 않음)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** 드래그(카메라 돌리기) 끝에 오는 클릭은 무시 */
export function isRealClick(e: ThreeEvent<MouseEvent>): boolean {
  return e.delta < 6
}

function RoomFloor({
  home,
  room,
  selected,
  ceiling,
  shadows,
  onSelect,
  onFly,
}: {
  home: Home
  room: Room
  selected: boolean
  ceiling: boolean
  shadows: boolean
  onSelect: (id: Id) => void
  onFly: (id: Id) => void
}) {
  const geo = useShapeGeometry(room)
  if (!geo) return null
  return (
    <group>
      <mesh
        geometry={geo}
        rotation-x={-Math.PI / 2}
        position-y={0.001}
        receiveShadow={shadows}
        onClick={(e) => {
          if (!isRealClick(e)) return
          e.stopPropagation()
          onSelect(room.id)
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          onFly(room.id)
        }}
      >
        <meshStandardMaterial color={floorColor(home, room)} roughness={room.kind === 'bathroom' ? 0.35 : 0.75} emissive="#e0a458" emissiveIntensity={selected ? 0.16 : 0} />
      </mesh>
      {ceiling && (
        <mesh geometry={geo} rotation-x={-Math.PI / 2} position-y={(room.ceilingHeight || 230) * S} castShadow={shadows}>
          <meshStandardMaterial color={ceilingColor(home, room)} roughness={0.95} side={DoubleSide} />
        </mesh>
      )}
    </group>
  )
}

export function Floors({
  home,
  selectedRoomId,
  ceilings,
  labels,
  shadows,
  onSelect,
  onFly,
}: {
  home: Home
  selectedRoomId?: Id
  ceilings: boolean
  labels: boolean
  shadows: boolean
  onSelect: (id: Id) => void
  onFly: (id: Id) => void
}) {
  return (
    <group>
      {home.rooms.map((r) => (
        <RoomFloor key={r.id} home={home} room={r} selected={r.id === selectedRoomId} ceiling={ceilings} shadows={shadows} onSelect={onSelect} onFly={onFly} />
      ))}
      {labels &&
        home.rooms.map((r) => {
          if (r.points.length < 3) return null
          const c = polygonCentroid(r.points)
          return (
            <ScreenLabel key={`l-${r.id}`} position={[c.x * S, 0.05, c.y * S]} title={r.name} sub={`${cm2ToM2(polygonArea(r.points))}㎡`} />
          )
        })}
    </group>
  )
}

/** 집 전체 아래 깔린 슬래브 (돌하우스에서 바닥 두께가 보이게) */
export function Slab({ minX, minY, maxX, maxY }: { minX: number; minY: number; maxX: number; maxY: number }) {
  const pad = 30
  const w = (maxX - minX + pad * 2) * S
  const d = (maxY - minY + pad * 2) * S
  return (
    <mesh position={[((minX + maxX) / 2) * S, -0.08, ((minY + maxY) / 2) * S]} receiveShadow>
      <boxGeometry args={[w, 0.16, d]} />
      <meshStandardMaterial color="#cfc8ba" roughness={1} />
    </mesh>
  )
}
