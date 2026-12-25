import { useState } from 'react'
import type { Id, Photo, Room } from '../../types.ts'
import { ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { cx } from '../ui.tsx'
import { PHOTO_DRAG_TYPE } from './PhotoThumb.tsx'

export type Bucket = 'all' | 'none' | Id

/** 왼쪽 방 목록: 거르기 + 사진을 끌어다 놓아 방 지정 */
export function RoomBuckets({
  rooms,
  photos,
  value,
  onChange,
  onAssign,
}: {
  rooms: Room[]
  photos: Photo[]
  value: Bucket
  onChange: (b: Bucket) => void
  onAssign: (photoId: Id, roomId: Id | undefined) => void
}) {
  const counts = new Map<string, number>()
  for (const p of photos) counts.set(p.roomId ?? 'none', (counts.get(p.roomId ?? 'none') ?? 0) + 1)
  const items: { key: Bucket; label: string; sub?: string; count: number; droppable: boolean }[] = [
    { key: 'all', label: '전체', count: photos.length, droppable: false },
    ...rooms.map((r) => ({ key: r.id, label: r.name, sub: ROOM_KIND_LABEL[r.kind], count: counts.get(r.id) ?? 0, droppable: true })),
    { key: 'none', label: '미분류', count: counts.get('none') ?? 0, droppable: true },
  ]
  return (
    <nav aria-label="방별 사진" className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((it) => (
        <BucketItem
          key={it.key}
          label={it.label}
          sub={it.sub}
          count={it.count}
          active={value === it.key}
          onClick={() => onChange(it.key)}
          onDropPhoto={it.droppable ? (photoId) => onAssign(photoId, it.key === 'none' ? undefined : it.key) : undefined}
        />
      ))}
    </nav>
  )
}

function BucketItem({
  label,
  sub,
  count,
  active,
  onClick,
  onDropPhoto,
}: {
  label: string
  sub?: string
  count: number
  active: boolean
  onClick: () => void
  onDropPhoto?: (photoId: Id) => void
}) {
  const [over, setOver] = useState(false)
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      onDragOver={(e) => {
        if (!onDropPhoto || !e.dataTransfer.types.includes(PHOTO_DRAG_TYPE)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false)
        const id = e.dataTransfer.getData(PHOTO_DRAG_TYPE)
        if (id && onDropPhoto) {
          e.preventDefault()
          onDropPhoto(id)
        }
      }}
      className={cx(
        'flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors lg:w-full',
        active ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-sunken',
        over && 'bg-volt-soft text-volt-ink ring-2 ring-volt',
      )}
    >
      <span className="min-w-0 flex-1 truncate font-medium">
        {label}
        {sub && sub !== label ? <span className={cx('ml-1 text-[11px] font-normal', active ? 'text-paper/70' : 'text-ink-3')}>{sub}</span> : null}
      </span>
      <span className={cx('rounded px-1.5 font-mono text-[11px]', active ? 'bg-paper/15' : count ? 'bg-sunken' : 'text-ink-3')}>{count}</span>
    </button>
  )
}
