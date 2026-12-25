import { useMemo } from 'react'
import type { Id, ProductCategory, Room, RoomKind } from '../../types.ts'
import { useAllProducts, useStore } from '../../store.ts'
import { CATEGORY_INFO, ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { cm2ToM2, formatWon, polygonArea, polygonPerimeter } from '../../lib/util.ts'
import { Badge, Button, Field, Input, Select, Textarea } from '../ui.tsx'
import { CloseButton, NumberField, SectionTitle } from './fields.tsx'
import { OPENING_KIND_LABEL, ROOM_TINT } from './constants.ts'
import * as act from './actions.ts'

const FINISH_SLOTS: { key: keyof Room['finishes']; label: string; categories: ProductCategory[] }[] = [
  { key: 'floor', label: '바닥', categories: ['flooring', 'tile'] },
  { key: 'walls', label: '벽', categories: ['wallpaper', 'paint', 'tile'] },
  { key: 'ceiling', label: '천장', categories: ['ceiling', 'paint', 'wallpaper'] },
]

const UNIT_LABEL = { each: '개', m2: '㎡', m: 'm' } as const

export function RoomInspector({
  room,
  onClose,
  onSelectOpening,
  onAddSpot,
}: {
  room: Room
  onClose: () => void
  onSelectOpening: (id: Id) => void
  onAddSpot: () => void
}) {
  const products = useAllProducts()
  const spots = useStore((s) => s.home.spots)
  const openings = useStore((s) => s.home.openings)
  const select = useStore((s) => s.select)

  const roomSpots = useMemo(() => spots.filter((s) => s.roomId === room.id), [spots, room.id])
  const roomOpenings = useMemo(() => openings.filter((o) => o.roomId === room.id), [openings, room.id])

  const areaM2 = cm2ToM2(polygonArea(room.points))
  const perimeter = polygonPerimeter(room.points)
  const openingArea = roomOpenings.reduce((s, o) => s + o.width * o.height, 0)
  const wallM2 = Math.max(0, Math.round(((perimeter * room.ceilingHeight - openingArea) / 10_000) * 10) / 10)

  const finishOptions = useMemo(
    () => Object.fromEntries(FINISH_SLOTS.map((f) => [f.key, products.filter((p) => f.categories.includes(p.category))])),
    [products],
  )

  const set = (patch: Partial<Room>, field: string) => act.updateRoom(room.id, patch, `room:${room.id}:${field}`)

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <span aria-hidden className="mt-1 size-4 shrink-0 rounded" style={{ background: ROOM_TINT[room.kind], boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .12)' }} />
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-medium text-ink-3">방</div>
          <h2 className="truncate text-[17px] font-bold tracking-tight">{room.name || '이름 없는 방'}</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-lg bg-sunken/60 p-2.5 text-center">
        <Metric label="바닥" value={`${areaM2}㎡`} sub={`${(areaM2 / 3.3058).toFixed(1)}평`} />
        <Metric label="둘레" value={`${(perimeter / 100).toFixed(1)}m`} sub={`꼭짓점 ${room.points.length}`} />
        <Metric label="벽 면적" value={`${wallM2}㎡`} sub="문·창 뺀 값" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label="이름" className="col-span-2">
          <Input value={room.name} onChange={(e) => set({ name: e.target.value }, 'name')} />
        </Field>
        <Field label="종류">
          <Select value={room.kind} onChange={(e) => set({ kind: e.target.value as RoomKind }, 'kind')}>
            {(Object.keys(ROOM_KIND_LABEL) as RoomKind[]).map((k) => (
              <option key={k} value={k}>
                {ROOM_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <NumberField label="천장 높이" value={room.ceilingHeight} min={150} max={600} onChange={(n) => set({ ceilingHeight: n }, 'ceiling')} />
      </div>

      <SectionTitle>마감재</SectionTitle>
      <div className="flex flex-col gap-2">
        {FINISH_SLOTS.map((f) => {
          const opts = finishOptions[f.key]
          const current = opts.find((p) => p.id === room.finishes[f.key])
          return (
            <Field key={f.key} label={f.label} hint={current ? `${formatWon(current.price)}/${UNIT_LABEL[current.priceUnit ?? 'each']}${current.brand ? ` · ${current.brand}` : ''}` : undefined}>
              <Select
                value={room.finishes[f.key] ?? ''}
                onChange={(e) => {
                  const finishes = { ...room.finishes }
                  if (e.target.value) finishes[f.key] = e.target.value
                  else delete finishes[f.key]
                  set({ finishes }, `finish-${f.key}`)
                }}
              >
                <option value="">{opts.length ? '고르지 않음' : '카탈로그에 마감재가 없어요'}</option>
                {f.categories.map((c) => {
                  const list = opts.filter((p) => p.category === c)
                  if (!list.length) return null
                  return (
                    <optgroup key={c} label={CATEGORY_INFO[c].label}>
                      {list.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.brand ? `${p.brand} ` : ''}
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </Select>
            </Field>
          )
        })}
      </div>

      <SectionTitle
        action={
          <Button size="sm" variant="ghost" onClick={onAddSpot} title="자리 도구 (S)">
            + 자리
          </Button>
        }
      >
        자리 {roomSpots.length}
      </SectionTitle>
      {roomSpots.length ? (
        <ul className="-mx-1 flex flex-col">
          {roomSpots.map((s) => {
            const p = products.find((x) => x.id === s.chosenProductId)
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => select({ roomId: room.id, spotId: s.id })}
                  className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-sunken"
                >
                  <span aria-hidden>{CATEGORY_INFO[s.category].emoji}</span>
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {p ? <Badge tone="leaf">선택됨</Badge> : <Badge>후보 {s.candidates.length}</Badge>}
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-[12.5px] text-ink-3">아직 자리가 없어요. 자리 도구(S)로 방 안을 눌러 만들어요.</p>
      )}

      {roomOpenings.length ? (
        <>
          <SectionTitle>문·창 {roomOpenings.length}</SectionTitle>
          <ul className="-mx-1 flex flex-col">
            {roomOpenings.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onSelectOpening(o.id)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-sunken">
                  <span className="min-w-0 flex-1 truncate">{OPENING_KIND_LABEL[o.kind]}</span>
                  <span className="font-mono text-[12px] text-ink-3">
                    {o.width}×{o.height}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Field label="메모">
        <Textarea value={room.notes ?? ''} placeholder="예: 북향이라 겨울에 추움, 콘센트 부족" onChange={(e) => set({ notes: e.target.value || undefined }, 'notes')} />
      </Field>

      <div className="flex items-center justify-between gap-2 border-t border-line-soft pt-3">
        <span className="text-[12px] text-ink-3">자리·문·창도 같이 지워져요. ⌘Z로 되돌릴 수 있어요.</span>
        <Button size="sm" variant="danger" onClick={() => act.deleteRoom(room.id)}>
          방 삭제
        </Button>
      </div>
    </div>
  )
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-[11px] text-ink-3">{label}</span>
      <span className="truncate text-[15px] font-bold tracking-tight">{value}</span>
      <span className="truncate text-[11px] text-ink-3">{sub}</span>
    </div>
  )
}
