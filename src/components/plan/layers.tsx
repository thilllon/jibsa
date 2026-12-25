import { memo, useMemo } from 'react'
import type { Opening, Room } from '../../types.ts'
import { cm2ToM2, edge, polygonArea, polygonCentroid } from '../../lib/util.ts'
import { ROOM_TINT, WALL_EXTERIOR, WALL_INTERIOR } from './constants.ts'
import { formatLength, inwardNormal, openingGeometry, projectOnSegment, wallSegments, type Camera } from './geometry.ts'

/** 도면 배경 격자: 10cm 보조선 / 1m 주선. 화면 공간 rect에 카메라 변환을 패턴으로 건다 */
export const GridLayer = memo(function GridLayer({ cam, width, height }: { cam: Camera; width: number; height: number }) {
  const showMinor = cam.k * 10 >= 6
  const major = cam.k * 100 >= 10 ? 100 : 500
  const t = `translate(${cam.x} ${cam.y}) scale(${cam.k})`
  const sw = 1 / cam.k
  return (
    <g aria-hidden>
      <defs>
        <pattern id="plan-grid-minor" width={10} height={10} patternUnits="userSpaceOnUse" patternTransform={t}>
          <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgb(47 93 138 / 0.07)" strokeWidth={sw} />
        </pattern>
        <pattern id="plan-grid-major" width={major} height={major} patternUnits="userSpaceOnUse" patternTransform={t}>
          <path d={`M ${major} 0 L 0 0 0 ${major}`} fill="none" stroke="rgb(47 93 138 / 0.16)" strokeWidth={sw} />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="var(--color-surface)" />
      {showMinor ? <rect width={width} height={height} fill="url(#plan-grid-minor)" /> : null}
      <rect width={width} height={height} fill="url(#plan-grid-major)" />
    </g>
  )
})

export const RoomFills = memo(function RoomFills({ rooms }: { rooms: Room[] }) {
  return (
    <g>
      {rooms.map((r) =>
        r.points.length >= 3 ? (
          <polygon key={r.id} points={r.points.map((p) => `${p.x},${p.y}`).join(' ')} fill={ROOM_TINT[r.kind]} fillOpacity={0.75} />
        ) : null,
      )}
    </g>
  )
})

export const Walls = memo(function Walls({ rooms }: { rooms: Room[] }) {
  const segs = useMemo(() => wallSegments(rooms), [rooms])
  return (
    <g stroke="var(--color-ink)" strokeLinecap="square">
      {segs.map((s, i) => (
        <line key={i} x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} strokeWidth={s.exterior ? WALL_EXTERIOR : WALL_INTERIOR} />
      ))}
    </g>
  )
})

/** 개구부 위치의 벽이 외벽인지 */
function wallThicknessAt(rooms: Room[], segs: ReturnType<typeof wallSegments>, o: Opening): number {
  const g = openingGeometry(
    o,
    rooms.find((r) => r.id === o.roomId),
  )
  if (!g) return WALL_INTERIOR
  for (const s of segs) if (projectOnSegment(g.center, s.a, s.b).distance < 1) return s.exterior ? WALL_EXTERIOR : WALL_INTERIOR
  return WALL_INTERIOR
}

export const Openings = memo(function Openings({ rooms, openings, k }: { rooms: Room[]; openings: Opening[]; k: number }) {
  const segs = useMemo(() => wallSegments(rooms), [rooms])
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms])
  return (
    <g>
      {openings.map((o) => (
        <OpeningShape key={o.id} o={o} room={roomById.get(o.roomId)} thickness={wallThicknessAt(rooms, segs, o)} k={k} />
      ))}
    </g>
  )
})

export function OpeningShape({
  o,
  room,
  thickness,
  k,
  ghost,
}: {
  o: Opening
  room: Room | undefined
  thickness: number
  k: number
  ghost?: boolean
}) {
  const g = openingGeometry(o, room)
  if (!g) return null
  const { a, b, center, dir, normal: n } = g
  const half = thickness / 2 + 1
  const P = (p: { x: number; y: number }) => `${p.x},${p.y}`
  const off = (p: { x: number; y: number }, s: number) => ({ x: p.x + n.x * s, y: p.y + n.y * s })
  const along = (p: { x: number; y: number }, s: number) => ({ x: p.x + dir.x * s, y: p.y + dir.y * s })
  const gap = [off(a, -half), off(b, -half), off(b, half), off(a, half)]
  const stroke = ghost ? 'var(--color-volt)' : 'var(--color-ink-2)'
  const thin = Math.max(1, 1.25 / k)
  const w = o.width

  let symbol = null
  if (o.kind === 'door') {
    const leaf = off(a, w)
    // 경첩 a에서 안쪽(n) 방향 문짝, b로 돌아오는 호
    const cross = n.x * dir.y - n.y * dir.x
    const sweep = cross > 0 ? 1 : 0
    symbol = (
      <>
        <line x1={a.x} y1={a.y} x2={leaf.x} y2={leaf.y} stroke={stroke} strokeWidth={thin * 2} />
        <path d={`M ${P(leaf)} A ${w} ${w} 0 0 ${sweep} ${P(b)}`} fill="none" stroke={stroke} strokeWidth={thin} strokeDasharray={`${4 / k} ${3 / k}`} />
      </>
    )
  } else if (o.kind === 'sliding-door') {
    const s = thickness / 4
    const p1 = off(a, -s)
    const p2 = off(along(center, w * 0.08), -s)
    const q1 = off(along(center, -w * 0.08), s)
    const q2 = off(b, s)
    symbol = (
      <>
        <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={stroke} strokeWidth={thin * 2.2} />
        <line x1={q1.x} y1={q1.y} x2={q2.x} y2={q2.y} stroke={stroke} strokeWidth={thin * 2.2} />
      </>
    )
  } else if (o.kind === 'window') {
    symbol = (
      <>
        {[-thickness / 2, 0, thickness / 2].map((s) => {
          const p = off(a, s)
          const q = off(b, s)
          return <line key={s} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={ghost ? stroke : 'var(--color-blueprint)'} strokeWidth={thin} />
        })}
      </>
    )
  } else {
    symbol = <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={stroke} strokeWidth={thin} strokeDasharray={`${3 / k} ${3 / k}`} />
  }

  return (
    <g opacity={ghost ? 0.85 : 1}>
      <polygon points={gap.map(P).join(' ')} fill={ghost ? 'var(--color-volt-soft)' : 'var(--color-surface)'} />
      {/* 문틀 */}
      {[a, b].map((p, i) => {
        const p1 = off(p, -half)
        const p2 = off(p, half)
        return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={stroke} strokeWidth={thin} />
      })}
      {symbol}
    </g>
  )
}

/** 글자 뒤 흰 테두리: 벽·가구 위에서도 읽히게 */
export function halo(k: number) {
  return { paintOrder: 'stroke' as const, stroke: 'var(--color-surface)', strokeWidth: 3 / k, strokeLinejoin: 'round' as const }
}

/** 방 이름 + 넓이 */
export const RoomLabels = memo(function RoomLabels({ rooms, k }: { rooms: Room[]; k: number }) {
  return (
    <g style={{ pointerEvents: 'none' }} textAnchor="middle" fontFamily="var(--font-sans)">
      {rooms.map((r) => {
        if (r.points.length < 3) return null
        const c = polygonCentroid(r.points)
        const area = cm2ToM2(polygonArea(r.points))
        const xs = r.points.map((p) => p.x)
        const widthPx = (Math.max(...xs) - Math.min(...xs)) * k
        if (widthPx < 36) return null
        const fs = Math.min(13, Math.max(10, widthPx / 9)) / k
        return (
          <g key={r.id} {...halo(k)}>
            <text x={c.x} y={c.y - fs * 0.15} fontSize={fs} fontWeight={700} fill="var(--color-ink)">
              {r.name}
            </text>
            <text x={c.x} y={c.y + fs * 1.05} fontSize={fs * 0.85} fill="var(--color-ink-3)">
              {area}㎡ · {(area / 3.3058).toFixed(1)}평
            </text>
          </g>
        )
      })}
    </g>
  )
})

/** 변 길이 (cm) — 방 안쪽에 변을 따라 */
export const Dimensions = memo(function Dimensions({ rooms, k, emphasizeRoomId }: { rooms: Room[]; k: number; emphasizeRoomId?: string }) {
  return (
    <g style={{ pointerEvents: 'none' }} fontFamily="var(--font-mono)" textAnchor="middle">
      {rooms.flatMap((r) =>
        r.points.map((_, i) => {
          const e = edge(r.points, i)
          if (e.length * k < 44) return null
          const n = inwardNormal(r.points, i)
          const strong = r.id === emphasizeRoomId
          const inset = (strong ? 20 : 15) / k
          const mid = { x: (e.a.x + e.b.x) / 2 + n.x * inset, y: (e.a.y + e.b.y) / 2 + n.y * inset }
          let ang = (Math.atan2(e.dir.y, e.dir.x) * 180) / Math.PI
          if (ang > 90 || ang <= -90) ang += 180
          const fs = (strong ? 11.5 : 10) / k
          return (
            <text
              key={`${r.id}-${i}`}
              x={mid.x}
              y={mid.y}
              dy={fs * 0.35}
              fontSize={fs}
              fill={strong ? 'var(--color-blueprint)' : 'var(--color-ink-3)'}
              fontWeight={strong ? 600 : 400}
              transform={`rotate(${ang} ${mid.x} ${mid.y})`}
              {...halo(k)}
            >
              {strong ? formatLength(e.length) : Math.round(e.length)}
            </text>
          )
        }),
      )}
    </g>
  )
})
