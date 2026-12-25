import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import type { Id, Photo, ProductCategory } from '../../types.ts'
import { useAllProducts, useStore } from '../../store.ts'
import { CATEGORY_GROUP_LABEL, CATEGORY_INFO, type CategoryGroup } from '../../lib/labels.ts'
import { defaultMount, estimateElevation, estimatePlanPosition, pickCandidates } from '../../lib/ai.ts'
import { Button, Input, Segmented, Select, cx } from '../ui.tsx'
import { placePopover, type PopoverPlacement } from './pins.ts'

const GROUPS = Object.keys(CATEGORY_GROUP_LABEL) as CategoryGroup[]
const CATEGORIES = Object.keys(CATEGORY_INFO) as ProductCategory[]

/** 카테고리 select 옵션 (묶음별) */
export function CategoryOptions() {
  return (
    <>
      {GROUPS.map((g) => (
        <optgroup key={g} label={CATEGORY_GROUP_LABEL[g]}>
          {CATEGORIES.filter((c) => CATEGORY_INFO[c].group === g).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_INFO[c].emoji} {CATEGORY_INFO[c].label}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

/** 사진 위 한 점을 찍었을 때: 새 자리 만들기 또는 기존 자리에 붙이기 */
export function PinPopover({ photo, u, v, onClose, onDone }: { photo: Photo; u: number; v: number; onClose: () => void; onDone: (spotId: Id) => void }) {
  const rooms = useStore((s) => s.home.rooms)
  const spots = useStore((s) => s.home.spots)
  const products = useAllProducts()
  const [roomId, setRoomId] = useState<Id | ''>(photo.roomId ?? rooms[0]?.id ?? '')
  const room = rooms.find((r) => r.id === roomId)
  const roomSpots = useMemo(() => spots.filter((s) => s.roomId === roomId), [spots, roomId])
  const [mode, setMode] = useState<'new' | 'attach'>('new')
  const [category, setCategory] = useState<ProductCategory>('lighting')
  const [name, setName] = useState('')

  const ensureRoom = () => {
    if (room && photo.roomId !== room.id) useStore.getState().updatePhoto(photo.id, { roomId: room.id })
  }

  const create = () => {
    if (!room) return
    ensureRoom()
    const mount = defaultMount(category)
    const id = useStore.getState().addSpot({
      roomId: room.id,
      name: name.trim() || CATEGORY_INFO[category].label,
      category,
      position: estimatePlanPosition(room, u, v),
      rotation: 0,
      elevation: estimateElevation(category, mount, room.ceilingHeight),
      mount,
      candidates: pickCandidates(products, category),
      quantity: 1,
      anchors: [{ photoId: photo.id, u, v }],
      status: 'idea',
    })
    onDone(id)
  }

  const attach = (spotId: Id) => {
    const spot = spots.find((s) => s.id === spotId)
    if (!spot) return
    ensureRoom()
    useStore.getState().updateSpot(spotId, { anchors: [...spot.anchors.filter((a) => a.photoId !== photo.id), { photoId: photo.id, u, v }] })
    onDone(spotId)
  }

  // 사진 틀(overflow-hidden) 밖으로 나가도 잘리지 않게 body에 fixed로 띄우고 화면 안으로 맞춘다
  const anchorRef = useRef<HTMLSpanElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<PopoverPlacement>()
  useLayoutEffect(() => {
    const update = () => {
      const a = anchorRef.current?.getBoundingClientRect()
      const box = boxRef.current
      if (!a || !box) return
      setPlace(placePopover({ x: a.left, y: a.top }, { w: box.offsetWidth, h: box.scrollHeight }, { w: window.innerWidth, h: window.innerHeight }))
    }
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined
    if (boxRef.current) ro?.observe(boxRef.current)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [u, v])
  const style: CSSProperties = place
    ? { left: place.left, top: place.top, maxHeight: place.maxHeight }
    : { left: 0, top: 0, visibility: 'hidden' }

  return (
    <>
      <span ref={anchorRef} aria-hidden className="pointer-events-none absolute size-0" style={{ left: `${u * 100}%`, top: `${v * 100}%` }} />
      {createPortal(
        <div
          ref={boxRef}
          role="dialog"
          aria-label="자리 핀 찍기"
          style={style}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              onClose()
            }
          }}
          className="fixed z-40 w-[min(280px,calc(100vw-16px))] overflow-y-auto rounded-xl bg-surface p-3 text-ink shadow-pop"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[13px] font-semibold">여기에 자리 표시</p>
            <button type="button" onClick={onClose} aria-label="닫기" className="rounded px-1.5 text-ink-3 hover:bg-sunken">
              ✕
            </button>
          </div>
          {!rooms.length ? (
            <p className="text-[12.5px] text-ink-3">먼저 평면도에서 방을 만들어 주세요. 자리는 방에 속해요.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {!photo.roomId ? (
                <label className="flex flex-col gap-1 text-[12px] text-ink-2">
                  이 사진의 방
                  <Select autoFocus value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </label>
              ) : null}
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'new', label: '새 자리' },
                  { value: 'attach', label: `기존 자리 ${roomSpots.length}` },
                ]}
              />
              {mode === 'new' ? (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    create()
                  }}
                >
                  <Select autoFocus={!!photo.roomId} aria-label="카테고리" value={category} onChange={(e) => setCategory(e.target.value as ProductCategory)}>
                    <CategoryOptions />
                  </Select>
                  <Input aria-label="자리 이름" placeholder={`이름 (예: ${CATEGORY_INFO[category].label})`} value={name} onChange={(e) => setName(e.target.value)} />
                  <Button type="submit" variant="primary" size="sm" disabled={!room}>
                    자리 만들기
                  </Button>
                </form>
              ) : roomSpots.length ? (
                <ul className="max-h-52 overflow-y-auto">
                  {roomSpots.map((s) => {
                    const here = s.anchors.some((a) => a.photoId === photo.id)
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => attach(s.id)}
                          className={cx('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-sunken')}
                        >
                          <span aria-hidden>{CATEGORY_INFO[s.category].emoji}</span>
                          <span className="min-w-0 flex-1 truncate">{s.name}</span>
                          {here ? <span className="text-[11px] text-ink-3">핀 옮기기</span> : null}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-[12.5px] text-ink-3">이 방에는 아직 자리가 없어요.</p>
              )}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
