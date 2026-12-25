import type { Photo, PhotoAnchor, Spot } from '../../types.ts'
import { useStore } from '../../store.ts'
import { usePhotoUrl } from '../../lib/photos.ts'
import { navigate } from '../../lib/router.ts'

function AnchorThumb({ photo, anchor, onOpen }: { photo: Photo; anchor: PhotoAnchor; onOpen: () => void }) {
  const url = usePhotoUrl(photo)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`사진 "${photo.name}"에서 보기`}
      title={photo.name}
      className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sunken shadow-card hover:ring-2 hover:ring-volt"
    >
      {url ? <img src={url} alt="" loading="lazy" className="size-full object-cover" /> : <span className="text-[20px]" aria-hidden>📷</span>}
      {/* 사진 안의 앵커 위치 */}
      <span
        aria-hidden
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-oak ring-2 ring-white"
        style={{ left: `${anchor.u * 100}%`, top: `${anchor.v * 100}%` }}
      />
    </button>
  )
}

/** 이 자리가 찍힌 사진들. 누르면 사진 화면으로 */
export function PhotoAnchors({ spot }: { spot: Spot }) {
  const photos = useStore((s) => s.home.photos)
  const select = useStore((s) => s.select)
  const items = spot.anchors.map((a) => ({ a, photo: photos.find((p) => p.id === a.photoId) })).filter((x): x is { a: PhotoAnchor; photo: Photo } => !!x.photo)

  if (!items.length) {
    return <p className="text-[12.5px] text-ink-3">아직 사진에 표시하지 않았어요. 사진 화면에서 이 자리를 찍어 두면 여기서 바로 볼 수 있어요.</p>
  }
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {items.map(({ a, photo }, i) => (
        <AnchorThumb
          key={`${a.photoId}-${i}`}
          photo={photo}
          anchor={a}
          onOpen={() => {
            select({ photoId: photo.id, spotId: spot.id, roomId: spot.roomId })
            navigate('/app/photos')
          }}
        />
      ))}
    </div>
  )
}
