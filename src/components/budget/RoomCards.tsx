import type { Home, Photo } from '../../types.ts'
import { ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { cm2ToM2, formatManwon, polygonArea } from '../../lib/util.ts'
import { navigate } from '../../lib/router.ts'
import { usePhotoUrl } from '../../lib/photos.ts'
import { useStore } from '../../store.ts'
import { Badge, Card } from '../ui.tsx'
import { progressFill, roomName, type RoomProgress } from './overview.ts'

function Thumb({ photo, fallback, color }: { photo?: Photo; fallback: string; color: string }) {
  const url = usePhotoUrl(photo)
  if (url) return <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
  return (
    <div className="flex h-full w-full items-center justify-center text-[12px] text-ink-3" style={{ background: color }}>
      {fallback}
    </div>
  )
}

/** 방 카드 목록: 사진, 자리 결정 수, 금액. 누르면 자리별 제품 화면으로 */
export function RoomCards({ home, rooms }: { home: Home; rooms: RoomProgress[] }) {
  const select = useStore((s) => s.select)
  const go = (roomId: string, path: string) => {
    select({ roomId })
    navigate(path)
  }
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rooms.map((r) => {
        const photo = home.photos.find((p) => p.roomId === r.room.id)
        const area = r.room.points.length >= 3 ? cm2ToM2(polygonArea(r.room.points)) : 0
        return (
          <li key={r.room.id}>
            <Card className="flex h-full flex-col overflow-hidden">
              <button type="button" onClick={() => go(r.room.id, '/app/spots')} className="group flex flex-1 flex-col text-left" aria-label={`${roomName(r.room)} 자리별 제품 보기`}>
                <div className="relative aspect-[16/9] overflow-hidden bg-sunken">
                  <Thumb photo={photo} fallback={photo ? '사진 불러오는 중' : '사진 없음'} color={progressFill(r.share)} />
                  <span className="absolute top-2 left-2 rounded-md bg-surface/90 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">{ROOM_KIND_LABEL[r.room.kind]}</span>
                  {r.photos > 1 && <span className="absolute top-2 right-2 rounded-md bg-ink/75 px-1.5 py-0.5 text-[11px] text-paper">사진 {r.photos}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold group-hover:underline">{roomName(r.room)}</span>
                    <span className="shrink-0 text-[12px] text-ink-3">{area ? `${area}㎡` : ''}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                    <div className="h-full rounded-full bg-leaf" style={{ width: `${(r.share ?? 0) * 100}%` }} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-2">
                    {r.spots ? (
                      <span>
                        자리 {r.decided}/{r.spots} 결정
                      </span>
                    ) : (
                      <span className="text-ink-3">자리 없음</span>
                    )}
                    {r.finishes > 0 ? <Badge tone="oak">마감 {r.finishes}/3</Badge> : <Badge>마감 미정</Badge>}
                    {r.cost > 0 && <span className="ml-auto font-medium tabular-nums">{formatManwon(r.cost)}</span>}
                  </div>
                </div>
              </button>
              <div className="flex border-t border-line-soft text-[12px]">
                <button type="button" className="flex-1 py-2 text-ink-2 hover:bg-sunken" onClick={() => go(r.room.id, '/app/photos')}>
                  사진
                </button>
                <button type="button" className="flex-1 border-l border-line-soft py-2 text-ink-2 hover:bg-sunken" onClick={() => go(r.room.id, '/app/plan')}>
                  평면도
                </button>
                <button type="button" className="flex-1 border-l border-line-soft py-2 text-ink-2 hover:bg-sunken" onClick={() => go(r.room.id, '/app/3d')}>
                  3D
                </button>
              </div>
            </Card>
          </li>
        )
      })}
    </ul>
  )
}
