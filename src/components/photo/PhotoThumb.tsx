import type { Photo } from '../../types.ts'
import { usePhotoUrl } from '../../lib/photos.ts'
import { cx } from '../ui.tsx'

export const PHOTO_DRAG_TYPE = 'application/x-jibsa-photo'

/** 썸네일 한 칸. 방 목록으로 끌어다 놓으면 방이 바뀐다 */
export function PhotoThumb({
  photo,
  active,
  pinCount,
  analyzing,
  error,
  onSelect,
}: {
  photo: Photo
  active: boolean
  pinCount: number
  analyzing: boolean
  error?: string
  onSelect: () => void
}) {
  const url = usePhotoUrl(photo)
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PHOTO_DRAG_TYPE, photo.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={onSelect}
      aria-label={`${photo.name} 사진 보기`}
      aria-current={active ? 'true' : undefined}
      className={cx(
        'group relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-sunken transition-shadow',
        active ? 'ring-2 ring-volt ring-offset-2 ring-offset-paper' : 'hover:ring-2 hover:ring-line',
      )}
    >
      {url ? <img src={url} alt="" loading="lazy" draggable={false} className="size-full object-cover" /> : <span className="block size-full animate-pulse bg-sunken" />}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-ink/70 to-transparent px-1.5 pt-4 pb-1 text-left text-[11px] font-medium text-white">
        <span className="min-w-0 flex-1 truncate">{photo.name}</span>
        {pinCount ? <span className="rounded bg-white/25 px-1">📍{pinCount}</span> : null}
        {photo.analysis ? <span title="AI 분석 완료">✨</span> : null}
      </span>
      {analyzing ? (
        <span className="absolute inset-0 grid place-items-center bg-ink/40 text-[11px] font-semibold text-white">
          <span className="animate-pulse">분석 중…</span>
        </span>
      ) : null}
      {error ? (
        <span className="absolute top-1 right-1 rounded bg-brick px-1 text-[10.5px] font-semibold text-white" title={error}>
          실패
        </span>
      ) : null}
    </button>
  )
}
