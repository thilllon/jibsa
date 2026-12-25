import type { Opening, Room, Vec2 } from '../../types.ts'
import { dist } from '../../lib/util.ts'
import { OpeningShape, halo } from './layers.tsx'
import { WALL_EXTERIOR } from './constants.ts'
import { footprintCorners, formatLength, openingGeometry, rotateHandlePos, type SnapResult } from './geometry.ts'
import type { SpotView } from './spots.tsx'

const P = (p: Vec2) => `${p.x},${p.y}`

export function SelectionOverlay({
  k,
  room,
  showVertices,
  spot,
  opening,
  openingRoom,
}: {
  k: number
  room?: Room
  showVertices: boolean
  spot?: SpotView
  opening?: Opening
  openingRoom?: Room
}) {
  const hs = 9 / k
  return (
    <g style={{ pointerEvents: 'none' }}>
      {room && room.points.length >= 2 ? (
        <>
          <polygon
            points={room.points.map(P).join(' ')}
            fill="var(--color-blueprint)"
            fillOpacity={showVertices ? 0.06 : 0.03}
            stroke="var(--color-blueprint)"
            strokeWidth={showVertices ? 2 : 1.25}
            strokeDasharray={showVertices ? undefined : '6 4'}
            vectorEffect="non-scaling-stroke"
          />
          {showVertices
            ? room.points.map((p, i) => (
                <rect
                  key={i}
                  x={p.x - hs / 2}
                  y={p.y - hs / 2}
                  width={hs}
                  height={hs}
                  fill="var(--color-surface)"
                  stroke="var(--color-blueprint)"
                  strokeWidth={1.75}
                  vectorEffect="non-scaling-stroke"
                />
              ))
            : null}
        </>
      ) : null}
      {spot ? <SpotSelection v={spot} k={k} /> : null}
      {opening ? <OpeningSelection o={opening} room={openingRoom} k={k} /> : null}
    </g>
  )
}

function SpotSelection({ v, k }: { v: SpotView; k: number }) {
  const { spot } = v
  if (v.shape === 'marker') {
    return <circle cx={spot.position.x} cy={spot.position.y} r={16 / k} fill="none" stroke="var(--color-blueprint)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
  }
  const pad = 4 / k
  const corners = footprintCorners(spot.position, v.w + pad * 2, v.d + pad * 2, spot.rotation)
  const gap = 22 / k
  const top = rotateHandlePos(spot.position, v.d + pad * 2, spot.rotation, 0)
  const handle = rotateHandlePos(spot.position, v.d, spot.rotation, gap)
  return (
    <>
      <polygon points={corners.map(P).join(' ')} fill="none" stroke="var(--color-blueprint)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <line x1={top.x} y1={top.y} x2={handle.x} y2={handle.y} stroke="var(--color-blueprint)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
      <circle cx={handle.x} cy={handle.y} r={6 / k} fill="var(--color-surface)" stroke="var(--color-blueprint)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <text x={handle.x} y={handle.y - 11 / k} fontSize={10 / k} textAnchor="middle" fill="var(--color-blueprint)" fontFamily="var(--font-mono)" {...halo(k)}>
        {Math.round(spot.rotation)}°
      </text>
    </>
  )
}

function OpeningSelection({ o, room, k }: { o: Opening; room?: Room; k: number }) {
  const g = openingGeometry(o, room)
  if (!g) return null
  const off = (p: Vec2, s: number) => ({ x: p.x + g.normal.x * s, y: p.y + g.normal.y * s })
  const h = WALL_EXTERIOR / 2 + 4 / k
  const pts = [off(g.a, -h), off(g.b, -h), off(g.b, h), off(g.a, h)]
  const labelAt = off(g.center, -(h + 12 / k))
  return (
    <>
      <polygon points={pts.map(P).join(' ')} fill="var(--color-volt)" fillOpacity={0.12} stroke="var(--color-volt)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <text x={labelAt.x} y={labelAt.y} dy={4 / k} fontSize={10.5 / k} textAnchor="middle" fill="var(--color-volt-ink)" fontFamily="var(--font-mono)" fontWeight={600} {...halo(k)}>
        {o.width}cm
      </text>
    </>
  )
}

export interface ToolPreview {
  rect?: { a: Vec2; b: Vec2 }
  poly?: Vec2[]
  hover?: SnapResult
  measure?: { a: Vec2; b: Vec2 }
  ghost?: { opening: Opening; room: Room }
}

export function ToolOverlay({ k, preview }: { k: number; preview: ToolPreview }) {
  const { rect, poly, hover, measure, ghost } = preview
  return (
    <g style={{ pointerEvents: 'none' }}>
      {ghost ? <OpeningShape o={ghost.opening} room={ghost.room} thickness={WALL_EXTERIOR} k={k} ghost /> : null}
      {rect ? <RectPreview a={rect.a} b={rect.b} k={k} /> : null}
      {poly && poly.length ? <PolyPreview points={poly} hover={hover?.point} k={k} /> : null}
      {measure ? <MeasureLine a={measure.a} b={measure.b} k={k} /> : null}
      {hover && hover.kind !== 'none' ? <SnapMark s={hover} k={k} /> : null}
    </g>
  )
}

function RectPreview({ a, b, k }: { a: Vec2; b: Vec2; k: number }) {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  const w = Math.abs(b.x - a.x)
  const h = Math.abs(b.y - a.y)
  const fs = 11 / k
  return (
    <>
      <rect x={x} y={y} width={w} height={h} fill="var(--color-blueprint)" fillOpacity={0.08} stroke="var(--color-blueprint)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      <g fontFamily="var(--font-mono)" fontSize={fs} fill="var(--color-blueprint)" textAnchor="middle" fontWeight={600} {...halo(k)}>
        <text x={x + w / 2} y={y - 6 / k}>
          {Math.round(w)}
        </text>
        <text x={x - 6 / k} y={y + h / 2} transform={`rotate(-90 ${x - 6 / k} ${y + h / 2})`}>
          {Math.round(h)}
        </text>
        {w > 0 && h > 0 ? (
          <text x={x + w / 2} y={y + h / 2 + fs / 3}>
            {(Math.round((w * h) / 1000) / 10).toFixed(1)}㎡
          </text>
        ) : null}
      </g>
    </>
  )
}

function PolyPreview({ points, hover, k }: { points: Vec2[]; hover?: Vec2; k: number }) {
  const all = hover ? [...points, hover] : points
  const first = points[0]
  const closable = points.length >= 3 && hover && dist(hover, first) < 12 / k
  const last = points[points.length - 1]
  return (
    <>
      {all.length >= 3 ? <polygon points={all.map(P).join(' ')} fill="var(--color-blueprint)" fillOpacity={0.06} /> : null}
      <polyline points={all.map(P).join(' ')} fill="none" stroke="var(--color-blueprint)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      {points.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={(i === 0 ? 6 : 4) / k}
          fill={i === 0 && closable ? 'var(--color-blueprint)' : 'var(--color-surface)'}
          stroke="var(--color-blueprint)"
          strokeWidth={1.75}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {hover && last ? <SegLabel a={last} b={hover} k={k} /> : null}
    </>
  )
}

function SegLabel({ a, b, k }: { a: Vec2; b: Vec2; k: number }) {
  const d = dist(a, b)
  if (d * k < 30) return null
  return (
    <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 8 / k} fontSize={11 / k} textAnchor="middle" fill="var(--color-blueprint)" fontFamily="var(--font-mono)" fontWeight={600} {...halo(k)}>
      {Math.round(d)}
    </text>
  )
}

function MeasureLine({ a, b, k }: { a: Vec2; b: Vec2; k: number }) {
  const d = dist(a, b)
  const ang = Math.atan2(b.y - a.y, a.x === b.x && a.y === b.y ? 1 : b.x - a.x)
  const nx = -Math.sin(ang) * (5 / k)
  const ny = Math.cos(ang) * (5 / k)
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  return (
    <g stroke="var(--color-brick)" vectorEffect="non-scaling-stroke">
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      {[a, b].map((p, i) => (
        <line key={i} x1={p.x - nx} y1={p.y - ny} x2={p.x + nx} y2={p.y + ny} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      ))}
      <g transform={`translate(${mid.x} ${mid.y})`}>
        <rect x={-34 / k} y={-22 / k} width={68 / k} height={17 / k} rx={4 / k} fill="var(--color-brick)" stroke="none" />
        <text y={-9.5 / k} fontSize={11 / k} textAnchor="middle" fill="white" stroke="none" fontFamily="var(--font-mono)" fontWeight={700}>
          {formatLength(d)}
        </text>
      </g>
    </g>
  )
}

function SnapMark({ s, k }: { s: SnapResult; k: number }) {
  const r = 5 / k
  const { x, y } = s.point
  const color = s.kind === 'grid' ? 'var(--color-ink-3)' : 'var(--color-volt)'
  if (s.kind === 'vertex') return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
  if (s.kind === 'edge') return <circle cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
  return (
    <g stroke={color} strokeWidth={1.25}>
      <line x1={x - r} y1={y} x2={x + r} y2={y} vectorEffect="non-scaling-stroke" />
      <line x1={x} y1={y - r} x2={x} y2={y + r} vectorEffect="non-scaling-stroke" />
    </g>
  )
}
