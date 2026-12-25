import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Id, Photo } from '../types.ts'
import { useStore } from '../store.ts'
import { deletePhoto } from '../lib/photos.ts'
import { CATEGORY_INFO, SPOT_STATUS_LABEL } from '../lib/labels.ts'
import { Button, Card, EmptyState, Input, PageHeader, Select, cx } from '../components/ui.tsx'
import { SpotInspector } from '../components/SpotInspector.tsx'
import { UploadZone } from '../components/photo/UploadZone.tsx'
import { useUpload } from '../components/photo/useUpload.ts'
import { ShootingGuide } from '../components/photo/ShootingGuide.tsx'
import { RoomBuckets, type Bucket } from '../components/photo/RoomBuckets.tsx'
import { PhotoThumb } from '../components/photo/PhotoThumb.tsx'
import { PhotoViewer, type GhostPin } from '../components/photo/PhotoViewer.tsx'
import { AnalysisPanel, NeedKey } from '../components/photo/AnalysisPanel.tsx'
import { useAnalysisQueue } from '../components/photo/analysisQueue.ts'
import { STATUS_PIN, isTypingTarget, pinsForPhoto } from '../components/photo/pins.ts'

type Panel = 'analysis' | 'spot' | null

/** 사진 작업대: 방별 분류 → 사진 위 자리 핀 → AI 분석 */
export default function Photos() {
  const photos = useStore((s) => s.home.photos)
  const rooms = useStore((s) => s.home.rooms)
  const spots = useStore((s) => s.home.spots)
  const selection = useStore((s) => s.selection)
  const hasKey = useStore((s) => !!s.home.settings.anthropicApiKey)

  const [bucket, setBucket] = useState<Bucket>('all')
  const [panel, setPanel] = useState<Panel>(null)
  const [pinMode, setPinMode] = useState(false)
  const [showItems, setShowItems] = useState(true)
  const [popover, setPopover] = useState<{ u: number; v: number }>()
  const [checked, setChecked] = useState<Set<number>>(new Set())

  const visible = useMemo(
    () => (bucket === 'all' ? photos : bucket === 'none' ? photos.filter((p) => !p.roomId || !rooms.some((r) => r.id === p.roomId)) : photos.filter((p) => p.roomId === bucket)),
    [photos, rooms, bucket],
  )
  const photo = visible.find((p) => p.id === selection.photoId) ?? visible[0]
  const index = photo ? visible.indexOf(photo) : -1
  const bucketRoom = rooms.find((r) => r.id === bucket)

  const selectPhoto = useCallback((p: Photo | undefined) => {
    const s = useStore.getState()
    s.select({ ...s.selection, photoId: p?.id, roomId: p?.roomId ?? s.selection.roomId })
    setPopover(undefined)
    setChecked(new Set())
  }, [])

  const selectSpot = useCallback((id: Id | undefined) => {
    const s = useStore.getState()
    s.select({ ...s.selection, spotId: id })
    setPanel(id ? 'spot' : null)
  }, [])

  const upload = useUpload(useCallback((added: Photo[]) => selectPhoto(added[0]), [selectPhoto]))

  // 키보드: ←/→ 사진 넘기기, Esc 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Escape') {
        if (popover) setPopover(undefined)
        else if (pinMode) setPinMode(false)
        else if (panel) setPanel(null)
        return
      }
      if (isTypingTarget(e.target) || popover) return
      if (e.key === 'ArrowRight' && index < visible.length - 1) selectPhoto(visible[index + 1])
      else if (e.key === 'ArrowLeft' && index > 0) selectPhoto(visible[index - 1])
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [popover, pinMode, panel, index, visible, selectPhoto])

  const unanalyzed = photos.filter((p) => !p.analysis)
  const q = useAnalysisQueue()
  const busy = !!q.running || q.queue.length > 0

  if (!photos.length) {
    return (
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <PageHeader title="사진" sub="집을 사진으로 읽어요" />
        <UploadZone onFiles={(f) => upload.upload(f)} state={upload} onDismiss={upload.dismiss} />
        <ShootingGuide />
      </div>
    )
  }

  const ghosts: GhostPin[] | undefined =
    panel === 'analysis' && photo?.analysis
      ? photo.analysis.suggestedSpots.map((s, i) => ({ index: i, u: s.u, v: s.v, label: s.name, checked: checked.has(i) }))
      : undefined
  const pins = photo ? pinsForPhoto(spots, photo.id) : []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="사진"
        sub={`${photos.length}장 · 핀 ${spots.filter((s) => s.anchors.length).length}개 · 분석 ${photos.length - unanalyzed.length}장`}
        actions={
          busy ? (
            <div role="status" className="flex items-center gap-2 rounded-lg bg-volt-soft px-3 py-1.5 text-[13px] text-volt-ink">
              <span className="size-3 animate-spin rounded-full border-2 border-volt border-t-transparent" aria-hidden />
              AI 분석 {Math.min(q.done + 1, q.total)}/{q.total}
              <Button size="sm" variant="ghost" onClick={q.cancel}>
                취소
              </Button>
            </div>
          ) : unanalyzed.length && hasKey ? (
            <Button variant="volt" onClick={() => q.enqueue(unanalyzed.map((p) => p.id))}>
              ✨ 분석 안 한 {unanalyzed.length}장 모두 분석
            </Button>
          ) : null
        }
      />

      <UploadZone
        compact
        onFiles={(f) => upload.upload(f, bucketRoom?.id)}
        state={upload}
        onDismiss={upload.dismiss}
        roomName={bucketRoom?.name}
      />

      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_360px]">
        <aside className="min-w-0">
          <p className="mb-1.5 hidden text-[12px] font-medium text-ink-3 lg:block">방 · 썸네일을 끌어다 놓아 옮기기</p>
          <RoomBuckets
            rooms={rooms}
            photos={photos}
            value={bucket}
            onChange={setBucket}
            onAssign={(photoId, roomId) => useStore.getState().updatePhoto(photoId, { roomId })}
          />
        </aside>

        <section className="flex min-w-0 flex-col gap-3" aria-label="사진 보기">
          {photo ? (
            <>
              <Toolbar
                key={photo.id}
                photo={photo}
                index={index}
                count={visible.length}
                pinMode={pinMode}
                onPinMode={() => {
                  setPinMode((v) => !v)
                  setPopover(undefined)
                }}
                showItems={showItems}
                onShowItems={() => setShowItems((v) => !v)}
                analysisOpen={panel === 'analysis'}
                onAnalysis={() => setPanel(panel === 'analysis' ? null : 'analysis')}
                onPrev={() => selectPhoto(visible[index - 1])}
                onNext={() => selectPhoto(visible[index + 1])}
                onDeleted={() => selectPhoto(visible[index + 1] ?? visible[index - 1])}
              />
              <PhotoViewer
                photo={photo}
                spots={spots}
                selectedSpotId={panel === 'spot' ? selection.spotId : undefined}
                onSelectSpot={selectSpot}
                pinMode={pinMode}
                showItems={showItems}
                ghosts={ghosts}
                onToggleGhost={(i) => {
                  const next = new Set(checked)
                  if (next.has(i)) next.delete(i)
                  else next.add(i)
                  setChecked(next)
                }}
                popover={popover}
                onPopover={setPopover}
              />
            </>
          ) : (
            <EmptyState title={bucketRoom ? `${bucketRoom.name} 사진이 아직 없어요` : '여기에는 사진이 없어요'}>
              위에서 사진을 올리면 {bucketRoom ? `${bucketRoom.name}에 바로 들어가요` : '미분류로 들어가요'}. 다른 방의 썸네일을 왼쪽 목록으로 끌어다 놓아도 돼요.
            </EmptyState>
          )}

          {visible.length ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 2xl:grid-cols-8" aria-label="사진 목록">
              {visible.map((p) => (
                <li key={p.id}>
                  <PhotoThumb
                    photo={p}
                    active={p.id === photo?.id}
                    pinCount={spots.filter((s) => s.anchors.some((a) => a.photoId === p.id)).length}
                    analyzing={q.running === p.id}
                    error={q.errors[p.id]}
                    onSelect={() => selectPhoto(p)}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <Card className="min-w-0 self-start lg:col-span-2 xl:sticky xl:top-4 xl:col-span-1 xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto">
          {panel === 'spot' && selection.spotId && spots.some((s) => s.id === selection.spotId) ? (
            <SpotInspector spotId={selection.spotId} onClose={() => selectSpot(undefined)} />
          ) : panel === 'analysis' && photo ? (
            <AnalysisPanel key={photo.id} photo={photo} checked={checked} onChecked={setChecked} onClose={() => setPanel(null)} onAdded={() => undefined} />
          ) : (
            <PinList photoName={photo?.name} pins={pins} onSelect={selectSpot} hasKey={hasKey} onPinMode={() => setPinMode(true)} />
          )}
        </Card>
      </div>
    </div>
  )
}

function Toolbar({
  photo,
  index,
  count,
  pinMode,
  onPinMode,
  showItems,
  onShowItems,
  analysisOpen,
  onAnalysis,
  onPrev,
  onNext,
  onDeleted,
}: {
  photo: Photo
  index: number
  count: number
  pinMode: boolean
  onPinMode: () => void
  showItems: boolean
  onShowItems: () => void
  analysisOpen: boolean
  onAnalysis: () => void
  onPrev: () => void
  onNext: () => void
  onDeleted: () => void
}) {
  const rooms = useStore((s) => s.home.rooms)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [name, setName] = useState(photo.name)

  const commitName = () => {
    const v = name.trim()
    if (v && v !== photo.name) useStore.getState().updatePhoto(photo.id, { name: v })
    else setName(photo.name)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={onPrev} disabled={index <= 0} aria-label="이전 사진 (←)">
          ←
        </Button>
        <span className="font-mono text-[12px] text-ink-3">
          {index + 1}/{count}
        </span>
        <Button size="sm" variant="ghost" onClick={onNext} disabled={index >= count - 1} aria-label="다음 사진 (→)">
          →
        </Button>
      </div>
      <Input
        aria-label="사진 이름"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        className="h-8 w-36 min-w-0 flex-1 sm:flex-none"
      />
      <Select
        aria-label="이 사진의 방"
        value={photo.roomId ?? ''}
        onChange={(e) => useStore.getState().updatePhoto(photo.id, { roomId: e.target.value || undefined })}
        className="h-8 max-w-40 text-[13px]"
      >
        <option value="">미분류</option>
        {rooms.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </Select>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant={pinMode ? 'volt' : 'secondary'} aria-pressed={pinMode} onClick={onPinMode}>
          📍 핀 찍기
        </Button>
        {photo.analysis ? (
          <Button size="sm" variant="ghost" aria-pressed={showItems} onClick={onShowItems} title="AI가 찾은 기존 물건 표시">
            {showItems ? '기존 물건 숨기기' : '기존 물건 보기'}
          </Button>
        ) : null}
        <Button size="sm" variant={analysisOpen ? 'primary' : 'secondary'} aria-pressed={analysisOpen} onClick={onAnalysis}>
          ✨ AI로 분석
        </Button>
        {confirmDelete ? (
          <span className="flex items-center gap-1">
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                onDeleted()
                void deletePhoto(photo.id)
              }}
            >
              지우기
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
              취소
            </Button>
          </span>
        ) : (
          <Button size="sm" variant="ghost" aria-label="사진 지우기" onClick={() => setConfirmDelete(true)}>
            🗑
          </Button>
        )}
      </div>
    </div>
  )
}

function PinList({
  photoName,
  pins,
  onSelect,
  hasKey,
  onPinMode,
}: {
  photoName?: string
  pins: ReturnType<typeof pinsForPhoto>
  onSelect: (id: Id) => void
  hasKey: boolean
  onPinMode: () => void
}) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <h2 className="text-[15px] font-bold">이 사진의 자리 {pins.length ? pins.length : ''}</h2>
      {pins.length ? (
        <ul className="-mx-1.5">
          {pins.map(({ spot, n }) => (
            <li key={spot.id}>
              <button type="button" onClick={() => onSelect(spot.id)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-sunken">
                <span className={cx('grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ring-2', STATUS_PIN[spot.status].bg, STATUS_PIN[spot.status].fg, STATUS_PIN[spot.status].ring)}>
                  {n}
                </span>
                <span aria-hidden>{CATEGORY_INFO[spot.category].emoji}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{spot.name}</span>
                <span className="shrink-0 text-[11.5px] text-ink-3">{SPOT_STATUS_LABEL[spot.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[12.5px] leading-relaxed text-ink-3">
          {photoName ? `‘${photoName}’에는 아직 핀이 없어요. ` : ''}
          <button type="button" className="font-semibold text-volt-ink underline" onClick={onPinMode}>
            핀 찍기
          </button>
          를 켜고 사진에서 조명·스위치·콘센트·커튼이 들어갈 곳을 눌러 보세요.
        </p>
      )}
      <ul className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line-soft pt-3 text-[11.5px] text-ink-3" aria-label="핀 색 범례">
        {(Object.keys(STATUS_PIN) as (keyof typeof STATUS_PIN)[]).map((k) => (
          <li key={k} className="flex items-center gap-1">
            <span className={cx('size-2.5 rounded-full ring-1', STATUS_PIN[k].bg, STATUS_PIN[k].ring)} />
            {SPOT_STATUS_LABEL[k]}
          </li>
        ))}
      </ul>
      <p className="text-[11.5px] text-ink-3">핀은 끌어서 옮길 수 있어요. 키보드로는 핀에 초점을 두고 화살표(Shift = 크게).</p>
      {!hasKey ? <NeedKey /> : null}
    </div>
  )
}
