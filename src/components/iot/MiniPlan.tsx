import { useMemo } from 'react'
import type { Id, Room, SimWorld } from '../../types.ts'
import { bounds, minuteToHHMM, polygonCentroid } from '../../lib/util.ts'
import { TRANSPORT_LABEL } from '../../lib/labels.ts'
import { MESH_HOP_CM, WIFI_RANGE_CM, isAccessPoint, providesTransport, type DeviceInfo } from '../../engine/iot.ts'
import { TRANSPORT_COLOR, primaryTransport } from './common.tsx'
import { cx } from '../ui.tsx'

/**
 * IoT용 간단 평면도. network 모드는 AP·허브 커버리지 원과 통신 방식별 색,
 * sim 모드는 시뮬레이터 상태(켜진 조명 빛, 감지 센서 깜빡임)를 보여준다.
 */

const DOT = 16

function isMeshRouter(d: DeviceInfo): boolean {
  const mesh = d.iot.transports.some((t) => t === 'thread' || t === 'zigbee')
  return mesh && (d.iot.role === 'router' || (d.iot.power !== 'battery' && !providesTransport(d, 'thread') && !providesTransport(d, 'zigbee')))
}

function lightLevel(world: SimWorld | undefined, d: DeviceInfo): number {
  const st = world?.devices[d.spot.id]
  if (!st || !(d.iot.capabilities.includes('onoff') || d.iot.capabilities.includes('brightness'))) return 0
  if (st.onoff === false) return 0
  if (st.onoff === undefined && !('brightness' in st)) return 0
  return typeof st.brightness === 'number' ? st.brightness / 100 : 1
}

function alertState(world: SimWorld | undefined, d: DeviceInfo): 'alarm' | 'active' | 'open' | null {
  const st = world?.devices[d.spot.id]
  if (!st) return null
  if (st.leak === true || st.smoke === true) return 'alarm'
  if (st.motion === true || st.occupancy === true) return 'active'
  if (st.contact === true || st.lock === false) return 'open'
  return null
}

export function MiniPlan({
  rooms,
  devices,
  mode,
  world,
  highlight,
  onSelect,
  className,
}: {
  rooms: Room[]
  devices: DeviceInfo[]
  mode: 'network' | 'sim'
  world?: SimWorld
  highlight?: ReadonlySet<Id>
  onSelect?: (spotId: Id) => void
  className?: string
}) {
  const box = useMemo(() => {
    const pts = [...rooms.flatMap((r) => r.points), ...devices.map((d) => d.spot.position)]
    if (!pts.length) return null
    const b = bounds(pts)
    const pad = 60
    return { x: b.minX - pad, y: b.minY - pad, w: b.maxX - b.minX + pad * 2, h: b.maxY - b.minY + pad * 2 }
  }, [rooms, devices])

  if (!box) {
    return <div className={cx('grid min-h-48 place-items-center rounded-xl bg-grid text-sm text-ink-3', className)}>평면도에 방이 없어요. 평면도 화면에서 방을 먼저 그려 주세요.</div>
  }

  const night = world ? world.minute < 6 * 60 || world.minute >= 19 * 60 : false
  const fontSize = Math.max(18, Math.min(box.w, box.h) / 34)
  const aps = devices.filter(isAccessPoint)
  const meshProviders = devices.filter((d) => providesTransport(d, 'thread') || providesTransport(d, 'zigbee'))
  const routers = devices.filter(isMeshRouter)

  return (
    <div className={cx('relative overflow-hidden rounded-xl', night && mode === 'sim' ? 'bg-ink' : 'bg-grid', className)}>
      <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="block h-auto w-full" role={onSelect ? 'group' : 'img'} aria-label={mode === 'sim' ? '시뮬레이터 평면도' : '네트워크 평면도'}>
        <defs>
          <radialGradient id="iot-glow">
            <stop offset="0%" stopColor="#ffd27a" stopOpacity="0.85" />
            <stop offset="60%" stopColor="#ffd27a" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#ffd27a" stopOpacity="0" />
          </radialGradient>
          <clipPath id="iot-rooms">
            {rooms.map((r) => (
              <polygon key={r.id} points={r.points.map((p) => `${p.x},${p.y}`).join(' ')} />
            ))}
          </clipPath>
        </defs>

        {rooms.map((r) => (
          <polygon
            key={r.id}
            points={r.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill={mode === 'sim' && night ? '#2a3539' : '#fffdf8'}
            stroke={mode === 'sim' && night ? '#4a575c' : '#9aa3a6'}
            strokeWidth={4}
          />
        ))}

        {mode === 'network' ? (
          <g clipPath="url(#iot-rooms)">
            {routers.map((d) => (
              <circle key={`r-${d.spot.id}`} cx={d.spot.position.x} cy={d.spot.position.y} r={MESH_HOP_CM} fill={TRANSPORT_COLOR[primaryTransport(d) ?? 'zigbee']} fillOpacity={0.035} />
            ))}
            {meshProviders.map((d) => (
              <circle key={`m-${d.spot.id}`} cx={d.spot.position.x} cy={d.spot.position.y} r={MESH_HOP_CM} fill={TRANSPORT_COLOR.thread} fillOpacity={0.07} stroke={TRANSPORT_COLOR.thread} strokeOpacity={0.6} strokeWidth={4} strokeDasharray="14 10" />
            ))}
            {aps.map((d) => (
              <circle key={`a-${d.spot.id}`} cx={d.spot.position.x} cy={d.spot.position.y} r={WIFI_RANGE_CM} fill={TRANSPORT_COLOR.wifi} fillOpacity={0.08} stroke={TRANSPORT_COLOR.wifi} strokeOpacity={0.7} strokeWidth={4} strokeDasharray="20 10" />
            ))}
          </g>
        ) : (
          <g clipPath="url(#iot-rooms)">
            {devices.map((d) => {
              const lv = lightLevel(world, d)
              if (!lv) return null
              return <circle key={`g-${d.spot.id}`} cx={d.spot.position.x} cy={d.spot.position.y} r={120 + 160 * lv} fill="url(#iot-glow)" opacity={0.45 + 0.55 * lv} />
            })}
          </g>
        )}

        {rooms.map((r) => {
          const c = polygonCentroid(r.points)
          return (
            <text key={`t-${r.id}`} x={c.x} y={c.y} textAnchor="middle" dominantBaseline="middle" fontSize={fontSize} fontWeight={600} fill={mode === 'sim' && night ? '#8b979b' : '#5b666a'} style={{ pointerEvents: 'none' }}>
              {r.name}
            </text>
          )
        })}

        {devices.map((d) => {
          const t = primaryTransport(d)
          const color = t ? TRANSPORT_COLOR[t] : '#5b666a'
          const hub = isAccessPoint(d) || meshProviders.includes(d)
          const lit = mode === 'sim' && lightLevel(world, d) > 0
          const alert = mode === 'sim' ? alertState(world, d) : null
          const hl = highlight?.has(d.spot.id)
          const { x, y } = d.spot.position
          const label = `${d.room?.name ? `${d.room.name} ` : ''}${d.spot.name}`
          return (
            <g
              key={d.spot.id}
              role={onSelect ? 'button' : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={onSelect ? `${label} 열기` : undefined}
              onClick={onSelect ? () => onSelect(d.spot.id) : undefined}
              onKeyDown={
                onSelect
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(d.spot.id)
                      }
                    }
                  : undefined
              }
              className={onSelect ? 'cursor-pointer outline-none [&:focus-visible>circle:first-of-type]:stroke-[#1fa39a]' : undefined}
            >
              <title>{label}</title>
              {hl ? <circle cx={x} cy={y} r={DOT * 2.4} fill="none" stroke="#c2462e" strokeWidth={5} /> : null}
              {alert ? (
                <circle cx={x} cy={y} r={DOT * 2.2} fill="none" stroke={alert === 'alarm' ? '#c2462e' : alert === 'active' ? '#1fa39a' : '#e0a458'} strokeWidth={6}>
                  <animate attributeName="r" values={`${DOT * 1.4};${DOT * 3}`} dur="1.2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="1;0" dur="1.2s" repeatCount="indefinite" />
                </circle>
              ) : null}
              {hub ? (
                <rect x={x - DOT} y={y - DOT} width={DOT * 2} height={DOT * 2} rx={6} fill={color} stroke="#fffdf8" strokeWidth={4} />
              ) : (
                <circle cx={x} cy={y} r={DOT} fill={lit ? '#ffd27a' : color} stroke={lit ? '#e0a458' : '#fffdf8'} strokeWidth={4} />
              )}
            </g>
          )
        })}

        {mode === 'sim' && world ? (
          <text x={box.x + box.w - 20} y={box.y + fontSize * 1.6} textAnchor="end" fontSize={fontSize * 1.4} fontWeight={700} fill={night ? '#fffdf8' : '#1f2a2e'} style={{ fontVariantNumeric: 'tabular-nums' }}>
            {minuteToHHMM(world.minute)}
          </text>
        ) : null}
      </svg>
    </div>
  )
}

/** 통신 방식 색 범례 */
export function PlanLegend({ devices }: { devices: DeviceInfo[] }) {
  const ts = [...new Set(devices.map(primaryTransport).filter((t): t is NonNullable<typeof t> => !!t))]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-3">
      {ts.map((t) => (
        <span key={t} className="inline-flex items-center gap-1">
          <span aria-hidden className="size-2.5 rounded-full" style={{ background: TRANSPORT_COLOR[t] }} />
          {TRANSPORT_LABEL[t]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span aria-hidden className="size-2.5 rounded-sm bg-ink-3" />
        허브·AP
      </span>
    </div>
  )
}
