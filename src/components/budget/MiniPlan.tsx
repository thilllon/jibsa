import type { Id } from '../../types.ts'
import { bounds, polygonCentroid } from '../../lib/util.ts'
import { progressFill, roomName, type RoomProgress } from './overview.ts'

/** 작은 평면도: 방마다 자리 결정률로 칠한다. 방을 누르면 그 방으로 간다 */
export function MiniPlan({ rooms, onRoom, className }: { rooms: RoomProgress[]; onRoom?: (id: Id) => void; className?: string }) {
  const pts = rooms.flatMap((r) => r.room.points)
  if (pts.length < 3) {
    return (
      <div className={`flex items-center justify-center rounded-lg bg-grid text-[12px] text-ink-3 ${className ?? ''}`}>
        방을 그리면 여기에 평면도가 보여요
      </div>
    )
  }
  const b = bounds(pts)
  const pad = 20
  const w = b.maxX - b.minX + pad * 2
  const h = b.maxY - b.minY + pad * 2
  // 글자 크기는 집 크기에 비례 (cm 좌표계)
  const font = Math.max(18, Math.min(w, h) / 22)

  return (
    <svg viewBox={`${b.minX - pad} ${b.minY - pad} ${w} ${h}`} className={className} role="group" aria-label="평면도 미리보기: 방마다 자리 결정률">
      {rooms.map((r) => {
        if (r.room.points.length < 3) return null
        const c = polygonCentroid(r.room.points)
        const rb = bounds(r.room.points)
        const small = rb.maxX - rb.minX < font * 4 || rb.maxY - rb.minY < font * 2.5
        const pct = r.share === null ? '자리 없음' : `${Math.round(r.share * 100)}%`
        const label = `${roomName(r.room)}, 결정 ${r.decided}/${r.spots}`
        return (
          <g
            key={r.room.id}
            role={onRoom ? 'button' : undefined}
            tabIndex={onRoom ? 0 : undefined}
            aria-label={label}
            onClick={onRoom ? () => onRoom(r.room.id) : undefined}
            onKeyDown={
              onRoom
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onRoom(r.room.id)
                    }
                  }
                : undefined
            }
            className={onRoom ? 'cursor-pointer outline-none [&:focus-visible>polygon]:stroke-volt [&:hover>polygon]:opacity-80' : undefined}
          >
            <title>{label}</title>
            <polygon
              points={r.room.points.map((p) => `${p.x},${p.y}`).join(' ')}
              fill={progressFill(r.share)}
              stroke="#1f2a2e"
              strokeWidth={Math.max(3, font / 6)}
              strokeLinejoin="round"
            />
            {!small && (
              <>
                <text x={c.x} y={c.y - font * 0.15} textAnchor="middle" fontSize={font} fontWeight={600} fill="#1f2a2e">
                  {roomName(r.room)}
                </text>
                <text x={c.x} y={c.y + font * 1.05} textAnchor="middle" fontSize={font * 0.85} fill="#3d4a4f">
                  {pct}
                </text>
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** 범례 */
export function MiniPlanLegend() {
  return (
    <div className="flex items-center gap-2 text-[11px] text-ink-3" aria-hidden>
      <span>결정률</span>
      <span className="h-2 w-20 rounded-full" style={{ background: `linear-gradient(to right, ${progressFill(0)}, ${progressFill(1)})` }} />
      <span className="inline-flex items-center gap-1">
        <i className="inline-block size-2 rounded-sm" style={{ background: progressFill(null) }} /> 자리 없음
      </span>
    </div>
  )
}
