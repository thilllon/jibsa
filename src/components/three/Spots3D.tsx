import { ScreenLabel } from './ScreenLabel.tsx'
import type { Capability, Id, Product, RoomKind, Spot, StateValue } from '../../types.ts'
import { CATEGORY_INFO } from '../../lib/labels.ts'
import { CATEGORY_TINT } from './colors.ts'
import { LookProvider, SpotModel } from './models/index.tsx'
import type { Placement } from './placement.ts'
import { isRealClick } from './Floors.tsx'
import { useView } from './viewStore.ts'

/** 자리 하나를 3D에 놓을 때 필요한 것을 미리 계산해 둔 묶음 */
export interface PlacedSpot {
  spot: Spot
  product?: Product
  placement: Placement
  roomKind?: RoomKind
  state?: Partial<Record<Capability, StateValue>>
  /** 켜진 조명이면 빛 색·세기 */
  glow?: { color: string; level: number }
}

export function Spots3D({ items, selectedId, shadows, onSelect }: { items: PlacedSpot[]; selectedId?: Id; shadows: boolean; onSelect: (s: Spot) => void }) {
  const hoverId = useView((s) => s.hoverId)
  const setHover = useView((s) => s.setHover)
  const hovered = items.find((it) => it.spot.id === hoverId)

  return (
    <group>
      {items.map((it) => (
        <SpotItem key={it.spot.id} it={it} hover={hoverId === it.spot.id} selected={selectedId === it.spot.id} shadows={shadows} onSelect={onSelect} setHover={setHover} />
      ))}
      {hovered && hovered.spot.id !== selectedId && (
        <ScreenLabel
          variant="spot"
          position={[hovered.placement.position[0], hovered.placement.position[1] + hovered.placement.h + 0.15, hovered.placement.position[2]]}
          title={`${CATEGORY_INFO[hovered.spot.category]?.emoji ?? ''} ${hovered.spot.name}`}
          sub={hovered.product ? hovered.product.name : '제품을 아직 고르지 않았어요'}
        />
      )}
    </group>
  )
}

function SpotItem({
  it,
  hover,
  selected,
  shadows,
  onSelect,
  setHover,
}: {
  it: PlacedSpot
  hover: boolean
  selected: boolean
  shadows: boolean
  onSelect: (s: Spot) => void
  setHover: (id?: Id) => void
}) {
  const { spot, product, placement: pl } = it
  const ghost = !product
  const color = product?.color || CATEGORY_TINT[spot.category] || '#cfc8ba'
  const hint = `${product?.name ?? ''} ${product?.tags?.join(' ') ?? ''} ${spot.name}`
  return (
    <group
      position={pl.position}
      rotation-y={pl.yaw}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(spot.id)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHover(undefined)
        document.body.style.cursor = ''
      }}
      onClick={(e) => {
        if (!isRealClick(e)) return
        e.stopPropagation()
        onSelect(spot)
      }}
    >
      <LookProvider look={{ ghost, highlight: selected ? 2 : hover ? 1 : 0, shadows }}>
        <SpotModel category={spot.category} mount={spot.mount} w={pl.w} d={pl.d} h={pl.h} color={color} hint={hint} roomKind={it.roomKind} state={it.state} glow={it.glow} />
        {ghost && (
          // 고르지 않은 자리: 윤곽 상자를 같이 그려 "빈 자리"임을 알린다
          <mesh position={[0, pl.h / 2, 0]}>
            <boxGeometry args={[pl.w, Math.max(0.01, pl.h), pl.d]} />
            <meshBasicMaterial color="#2f5d8a" wireframe transparent opacity={hover || selected ? 0.7 : 0.35} />
          </mesh>
        )}
      </LookProvider>
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={-pl.position[1] + 0.012}>
          <ringGeometry args={[Math.max(pl.w, pl.d) / 2 + 0.06, Math.max(pl.w, pl.d) / 2 + 0.11, 48]} />
          <meshBasicMaterial color="#e0a458" transparent opacity={0.9} />
        </mesh>
      )}
    </group>
  )
}
