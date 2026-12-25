import { memo } from 'react'
import type { Product, Spot, Transport } from '../../types.ts'
import { CATEGORY_INFO, SPOT_STATUS_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'
import { TRANSPORT_RING, spotLayer, type Layers } from './constants.ts'
import { footprintSize, isIotSpot, spotShape, type SpotShape } from './geometry.ts'
import { halo } from './layers.tsx'

export interface SpotView {
  spot: Spot
  product?: Product
  shape: SpotShape
  w: number
  d: number
  color: string
  layer: 'furniture' | 'fixture' | 'iot'
  iot: boolean
  transport?: Transport
}

const GROUP_COLOR = { furniture: '#e0a458', fixture: '#2f5d8a', iot: '#1fa39a' }

export function buildSpotView(spot: Spot, product: Product | undefined): SpotView {
  const iot = isIotSpot(spot, product)
  const layer = spotLayer(spot.category, !!product?.iot)
  const { w, d } = footprintSize(spot, product)
  return {
    spot,
    product,
    shape: spotShape(spot, product),
    w,
    d,
    color: product?.color || GROUP_COLOR[layer],
    layer,
    iot,
    transport: product?.iot?.transports[0],
  }
}

export function visibleSpot(v: SpotView, layers: Layers): boolean {
  return layers[v.layer]
}

export const SpotsLayer = memo(function SpotsLayer({ views, k, showAnchors, markerR }: { views: SpotView[]; k: number; showAnchors: boolean; markerR: number }) {
  return (
    <g>
      {views.map((v) => (v.shape === 'rect' ? <RectSpot key={v.spot.id} v={v} k={k} showAnchors={showAnchors} /> : null))}
      {views.map((v) => (v.shape === 'marker' ? <MarkerSpot key={v.spot.id} v={v} k={k} showAnchors={showAnchors} r={markerR} /> : null))}
    </g>
  )
})

function tooltip(v: SpotView): string {
  const parts = [v.spot.name, CATEGORY_INFO[v.spot.category].label, SPOT_STATUS_LABEL[v.spot.status]]
  if (v.product) parts.push(v.product.name)
  if (v.transport) parts.push(TRANSPORT_LABEL[v.transport])
  return parts.join(' · ')
}

function AnchorBadge({ count, x, y, k }: { count: number; x: number; y: number; k: number }) {
  const r = 7 / k
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="var(--color-oak)" stroke="var(--color-surface)" strokeWidth={1.5 / k} />
      <text fontSize={8.5 / k} textAnchor="middle" dy={3 / k} fill="var(--color-ink)" fontWeight={700} fontFamily="var(--font-sans)">
        {count}
      </text>
    </g>
  )
}

function RectSpot({ v, k, showAnchors }: { v: SpotView; k: number; showAnchors: boolean }) {
  const { spot, w, d, color } = v
  const chosen = !!v.product
  const back = Math.min(d * 0.14, 14)
  const minSide = Math.min(w, d)
  const emojiPx = Math.min(16, minSide * k * 0.55)
  const showName = w * k > 70 && d * k > 34
  return (
    <g transform={`translate(${spot.position.x} ${spot.position.y}) rotate(${spot.rotation})`}>
      <title>{tooltip(v)}</title>
      <rect
        x={-w / 2}
        y={-d / 2}
        width={w}
        height={d}
        rx={Math.min(4, minSide / 6)}
        fill={color}
        fillOpacity={chosen ? 0.5 : 0.16}
        stroke={chosen ? color : 'var(--color-ink-3)'}
        strokeWidth={chosen ? 1.5 : 1.25}
        strokeDasharray={chosen ? undefined : '5 3'}
        vectorEffect="non-scaling-stroke"
      />
      {/* 등받이·헤드보드 쪽(로컬 -y)을 진하게: 방향이 보이게 */}
      <rect x={-w / 2} y={-d / 2} width={w} height={back} fill={chosen ? color : 'var(--color-ink-3)'} fillOpacity={chosen ? 0.85 : 0.2} rx={Math.min(3, back / 2)} />
      <g transform={`rotate(${-spot.rotation})`} style={{ pointerEvents: 'none' }} textAnchor="middle" fontFamily="var(--font-sans)">
        {emojiPx >= 7 ? (
          <text fontSize={emojiPx / k} dy={showName ? -2 / k : emojiPx / k / 3}>
            {CATEGORY_INFO[spot.category].emoji}
          </text>
        ) : null}
        {showName ? (
          <text fontSize={10 / k} dy={12 / k} fill="var(--color-ink-2)" fontWeight={600} {...halo(k)}>
            {truncate(spot.name, Math.floor((w * k) / 9))}
          </text>
        ) : null}
      </g>
      {showAnchors && spot.anchors.length ? <AnchorBadge count={spot.anchors.length} x={w / 2} y={-d / 2} k={k} /> : null}
    </g>
  )
}

function MarkerSpot({ v, k, showAnchors, r }: { v: SpotView; k: number; showAnchors: boolean; r: number }) {
  const { spot } = v
  const chosen = !!v.product
  const ring = v.transport ? TRANSPORT_RING[v.transport] : undefined
  const isIot = v.layer === 'iot'
  const stroke = !chosen ? 'var(--color-ink-3)' : isIot ? 'var(--color-volt)' : v.color
  return (
    <g transform={`translate(${spot.position.x} ${spot.position.y})`}>
      <title>{tooltip(v)}</title>
      <circle
        r={r}
        fill={isIot ? 'var(--color-volt-soft)' : 'var(--color-surface)'}
        stroke={stroke}
        strokeWidth={ring?.width ?? 1.5}
        strokeDasharray={!chosen ? '3 2.5' : ring?.dash}
        vectorEffect="non-scaling-stroke"
      />
      {ring?.double && chosen ? <circle r={r + 3 / k} fill="none" stroke={stroke} strokeWidth={1} vectorEffect="non-scaling-stroke" /> : null}
      {v.product?.iot?.matter ? <circle cx={r * 0.72} cy={r * 0.72} r={2.6 / k} fill="var(--color-ink)" /> : null}
      <text fontSize={11 / k} textAnchor="middle" dy={4 / k} style={{ pointerEvents: 'none' }}>
        {CATEGORY_INFO[spot.category].emoji}
      </text>
      {showAnchors && spot.anchors.length ? <AnchorBadge count={spot.anchors.length} x={-r * 0.9} y={-r * 0.9} k={k} /> : null}
    </g>
  )
}

function truncate(s: string, n: number): string {
  if (n < 2) return ''
  return s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s
}
