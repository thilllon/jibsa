import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Id, Photo, Spot } from '../../types.ts'
import { useStore } from '../../store.ts'
import { usePhotoUrl } from '../../lib/photos.ts'
import { CATEGORY_INFO, SPOT_STATUS_LABEL } from '../../lib/labels.ts'
import { clamp } from '../../lib/util.ts'
import { cx } from '../ui.tsx'
import { PinPopover } from './PinPopover.tsx'
import { STATUS_PIN, pinsForPhoto } from './pins.ts'

export interface GhostPin {
  index: number
  u: number
  v: number
  label: string
  checked: boolean
}

interface Drag {
  spotId: Id
  u: number
  v: number
  startX: number
  startY: number
  moved: boolean
}

/** 큰 사진 + 자리 핀. 핀 찍기 모드면 사진을 눌러 새 자리를 만든다 */
export function PhotoViewer({
  photo,
  spots,
  selectedSpotId,
  onSelectSpot,
  pinMode,
  showItems,
  ghosts,
  onToggleGhost,
  popover,
  onPopover,
}: {
  photo: Photo
  spots: Spot[]
  selectedSpotId?: Id
  onSelectSpot: (id: Id) => void
  pinMode: boolean
  showItems: boolean
  ghosts?: GhostPin[]
  onToggleGhost?: (index: number) => void
  popover?: { u: number; v: number }
  onPopover: (p: { u: number; v: number } | undefined) => void
}) {
  const url = usePhotoUrl(photo)
  const frameRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag>()
  const pins = pinsForPhoto(spots, photo.id)
  const ratio = photo.width && photo.height ? photo.width / photo.height : 4 / 3

  const toUV = (clientX: number, clientY: number) => {
    const r = frameRef.current?.getBoundingClientRect()
    if (!r || !r.width || !r.height) return { u: 0.5, v: 0.5 }
    return { u: clamp((clientX - r.left) / r.width, 0, 1), v: clamp((clientY - r.top) / r.height, 0, 1) }
  }

  const moveAnchor = (spot: Spot, u: number, v: number) => {
    useStore.getState().updateSpot(spot.id, {
      anchors: spot.anchors.map((a) => (a.photoId === photo.id ? { ...a, u: round3(u), v: round3(v) } : a)),
    })
  }

  const onPinDown = (e: PointerEvent<HTMLButtonElement>, spot: Spot, u: number, v: number) => {
    e.stopPropagation()
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ spotId: spot.id, u, v, startX: e.clientX, startY: e.clientY, moved: false })
  }
  const onPinMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4
    if (!moved) return
    setDrag({ ...drag, ...toUV(e.clientX, e.clientY), moved })
  }
  const onPinUp = (spot: Spot) => {
    if (!drag) return
    if (drag.moved) moveAnchor(spot, drag.u, drag.v)
    else onSelectSpot(spot.id)
    setDrag(undefined)
  }
  // 키보드로도 핀을 옮길 수 있게 (Shift = 크게)
  const onPinKey = (e: KeyboardEvent<HTMLButtonElement>, spot: Spot, u: number, v: number) => {
    const step = e.shiftKey ? 0.05 : 0.01
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    e.stopPropagation()
    moveAnchor(spot, clamp(u + d[0], 0, 1), clamp(v + d[1], 0, 1))
  }

  return (
    <div className="relative flex min-h-[220px] items-center justify-center overflow-hidden rounded-xl bg-ink p-2 sm:p-3">
      <div
        ref={frameRef}
        className={cx('relative select-none', pinMode && 'cursor-crosshair')}
        style={{ aspectRatio: String(ratio), width: `min(100%, calc(68dvh * ${ratio}))` }}
        onClick={(e) => {
          if (!pinMode) {
            if (popover) onPopover(undefined)
            return
          }
          onPopover(toUV(e.clientX, e.clientY))
        }}
      >
        {url ? (
          <img src={url} alt={photo.name} draggable={false} className="pointer-events-none size-full rounded-md object-contain" />
        ) : (
          <div className="grid size-full place-items-center rounded-md bg-ink-2 text-[13px] text-paper/70">사진을 불러오는 중…</div>
        )}

        {showItems && photo.analysis
          ? photo.analysis.existingItems.map((it, i) => (
              <span
                key={`item-${i}`}
                style={{ left: `${it.u * 100}%`, top: `${it.v * 100}%` }}
                className={cx(
                  'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap backdrop-blur-sm',
                  it.keep ? 'border-white/70 bg-ink/35 text-white' : 'border-dashed border-brick-soft bg-brick/40 text-white',
                )}
              >
                {it.label}
                {it.keep ? '' : ' · 교체'}
              </span>
            ))
          : null}

        {ghosts?.map((g) => (
          <button
            key={`ghost-${g.index}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleGhost?.(g.index)
            }}
            aria-pressed={g.checked}
            aria-label={`AI 제안 ${g.index + 1}: ${g.label} ${g.checked ? '선택됨' : '선택 안 됨'}`}
            title={g.label}
            style={{ left: `${g.u * 100}%`, top: `${g.v * 100}%` }}
            className={cx(
              'absolute z-[5] grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-dashed text-[11px] font-bold transition-colors',
              g.checked ? 'border-volt bg-volt/80 text-white' : 'border-white/80 bg-ink/40 text-white',
            )}
          >
            {g.index + 1}
          </button>
        ))}

        {pins.map(({ spot, anchor, n }) => {
          const live = drag?.spotId === spot.id && drag.moved ? drag : anchor
          const tone = STATUS_PIN[spot.status]
          const active = spot.id === selectedSpotId
          return (
            <button
              key={spot.id}
              type="button"
              onPointerDown={(e) => onPinDown(e, spot, anchor.u, anchor.v)}
              onPointerMove={onPinMove}
              onPointerUp={() => onPinUp(spot)}
              onPointerCancel={() => setDrag(undefined)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectSpot(spot.id)
                } else onPinKey(e, spot, anchor.u, anchor.v)
              }}
              aria-label={`${n}. ${spot.name} (${CATEGORY_INFO[spot.category].label}, ${SPOT_STATUS_LABEL[spot.status]}) — 화살표로 옮기기`}
              title={`${spot.name} · ${SPOT_STATUS_LABEL[spot.status]}`}
              style={{ left: `${live.u * 100}%`, top: `${live.v * 100}%`, touchAction: 'none' }}
              className={cx(
                'group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 cursor-grab items-center gap-0.5 rounded-full py-0.5 pr-2 pl-0.5 text-[12px] font-bold shadow-pop ring-2 transition-transform active:cursor-grabbing',
                tone.bg,
                tone.fg,
                active ? 'scale-110 ring-white' : tone.ring,
              )}
            >
              <span className="grid size-5 place-items-center rounded-full bg-white/90 text-[11px] text-ink">{n}</span>
              <span aria-hidden>{CATEGORY_INFO[spot.category].emoji}</span>
              <span className={cx('max-w-28 truncate text-[11.5px] font-semibold', active ? 'inline' : 'hidden group-hover:inline group-focus-visible:inline')}>{spot.name}</span>
            </button>
          )
        })}

        {popover ? <PinPopover photo={photo} u={popover.u} v={popover.v} onClose={() => onPopover(undefined)} onDone={(id) => (onPopover(undefined), onSelectSpot(id))} /> : null}
      </div>

      {pinMode ? (
        <p className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-volt px-3 py-1 text-[12px] font-semibold text-white shadow-pop">
          사진에서 자리를 눌러 주세요 · Esc로 끝내기
        </p>
      ) : null}
    </div>
  )
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000
}
