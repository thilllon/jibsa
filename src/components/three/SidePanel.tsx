import type { Id } from '../../types.ts'
import { chosenProduct, useStore } from '../../store.ts'
import { CATEGORY_INFO, ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { cm2ToM2, formatManwon, polygonArea } from '../../lib/util.ts'
import { href } from '../../lib/router.ts'
import { SpotInspector } from '../SpotInspector.tsx'
import { Badge, Button, Card } from '../ui.tsx'
import { useView } from './viewStore.ts'

/** 3D 옆 패널: 자리를 고르면 자리 상세, 방만 고르면 방 요약 */
export function SidePanel() {
  const selection = useStore((s) => s.selection)
  const spotExists = useStore((s) => !!selection.spotId && s.home.spots.some((x) => x.id === selection.spotId))
  const select = useStore((s) => s.select)

  if (selection.spotId && spotExists) {
    return (
      <Card className="overflow-hidden">
        <SpotInspector spotId={selection.spotId} onClose={() => select({ roomId: selection.roomId })} />
      </Card>
    )
  }
  if (selection.roomId) return <RoomCard roomId={selection.roomId} onClose={() => select({})} />
  return null
}

function RoomCard({ roomId, onClose }: { roomId: Id; onClose: () => void }) {
  const home = useStore((s) => s.home)
  const select = useStore((s) => s.select)
  const flyTo = useView((s) => s.flyTo)
  const setMode = useView((s) => s.setMode)
  const room = home.rooms.find((r) => r.id === roomId)
  if (!room) return null
  const spots = home.spots.filter((s) => s.roomId === roomId)
  const decided = spots.filter((s) => s.chosenProductId)
  const cost = decided.reduce((sum, s) => sum + (chosenProduct(home, s)?.price ?? 0) * (s.quantity || 1), 0)

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[12px] text-ink-3">{ROOM_KIND_LABEL[room.kind]}</p>
          <h2 className="text-lg font-bold tracking-tight">{room.name}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="패널 닫기" className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-sunken hover:text-ink">
          ✕
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-sunken px-2 py-1.5">
          <dt className="text-[11px] text-ink-3">넓이</dt>
          <dd className="text-sm font-semibold">{cm2ToM2(polygonArea(room.points))}㎡</dd>
        </div>
        <div className="rounded-lg bg-sunken px-2 py-1.5">
          <dt className="text-[11px] text-ink-3">천장</dt>
          <dd className="text-sm font-semibold">{room.ceilingHeight}cm</dd>
        </div>
        <div className="rounded-lg bg-sunken px-2 py-1.5">
          <dt className="text-[11px] text-ink-3">고른 제품</dt>
          <dd className="text-sm font-semibold">
            {decided.length}/{spots.length}
          </dd>
        </div>
      </dl>
      {cost > 0 && <p className="mt-2 text-[12.5px] text-ink-3">이 방 제품 합계 약 {formatManwon(cost)}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button size="sm" onClick={() => flyTo(room.id)}>
          이 방 보기
        </Button>
        <Button
          size="sm"
          onClick={() => {
            setMode('walk')
            // 카메라가 바뀐 다음 프레임에 순간이동
            requestAnimationFrame(() => flyTo(room.id))
          }}
        >
          방 안에 서 보기
        </Button>
        <a href={href('/app/plan')} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[13px] font-medium text-ink-2 hover:bg-sunken">
          평면도에서 고치기
        </a>
      </div>

      <h3 className="mt-4 mb-1.5 text-[12.5px] font-semibold text-ink-2">자리 {spots.length}곳</h3>
      {spots.length === 0 ? (
        <p className="text-[12.5px] text-ink-3">아직 자리가 없어요. 평면도나 자리별 제품 화면에서 추가할 수 있어요.</p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
          {spots.map((s) => {
            const p = chosenProduct(home, s)
            return (
              <li key={s.id}>
                <button type="button" onClick={() => select({ spotId: s.id, roomId: s.roomId })} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] hover:bg-sunken">
                  <span aria-hidden>{CATEGORY_INFO[s.category]?.emoji}</span>
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {p ? <span className="max-w-32 truncate text-[11.5px] text-ink-3">{p.name}</span> : <Badge tone="oak">미정</Badge>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
