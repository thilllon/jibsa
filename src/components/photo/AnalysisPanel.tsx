import { useMemo, useState } from 'react'
import type { Id, Photo, PhotoAnalysis } from '../../types.ts'
import { useStore } from '../../store.ts'
import { applyAnalysis, roomFromAnalysis } from '../../lib/ai.ts'
import { CATEGORY_INFO, MOUNT_LABEL, ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { href } from '../../lib/router.ts'
import { Badge, Button, Select, cx } from '../ui.tsx'
import { useAnalysisQueue } from './analysisQueue.ts'

const CONDITION: Record<PhotoAnalysis['surfaces'][number]['condition'], { label: string; tone: 'leaf' | 'oak' | 'brick' }> = {
  good: { label: '양호', tone: 'leaf' },
  worn: { label: '낡음', tone: 'oak' },
  damaged: { label: '손상', tone: 'brick' },
}
const SURFACE_LABEL = { floor: '바닥', walls: '벽', ceiling: '천장' } as const

/** API 키가 없을 때 안내 */
export function NeedKey({ className }: { className?: string }) {
  return (
    <div className={cx('rounded-lg bg-oak-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-oak-ink', className)}>
      AI 분석은 본인 Anthropic API 키로 돌아가요. 키는 이 브라우저에만 저장돼요.{' '}
      <a href={href('/app/settings')} className="font-semibold underline">
        설정에서 키 넣기 →
      </a>
    </div>
  )
}

/** 오른쪽 패널: 사진 한 장의 AI 분석 결과와 "선택한 자리 추가" */
export function AnalysisPanel({
  photo,
  checked,
  onChecked,
  onClose,
  onAdded,
}: {
  photo: Photo
  checked: Set<number>
  onChecked: (next: Set<number>) => void
  onClose: () => void
  onAdded: (spotIds: Id[]) => void
}) {
  const hasKey = useStore((s) => !!s.home.settings.anthropicApiKey)
  const model = useStore((s) => s.home.settings.aiModel)
  const running = useAnalysisQueue((s) => s.running === photo.id)
  const queued = useAnalysisQueue((s) => s.queue.includes(photo.id))
  const error = useAnalysisQueue((s) => s.errors[photo.id])
  const a = photo.analysis

  return (
    <section aria-label="AI 분석" className="flex flex-col gap-3 p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold">✨ AI 분석</h2>
          {a ? (
            <p className="text-[11.5px] text-ink-3">
              {a.model} · {new Date(a.analyzedAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}
            </p>
          ) : null}
        </div>
        <button type="button" onClick={onClose} aria-label="분석 패널 닫기" className="rounded px-1.5 py-0.5 text-ink-3 hover:bg-sunken">
          ✕
        </button>
      </header>

      {!hasKey ? <NeedKey /> : null}

      {running || queued ? (
        <div role="status" className="flex items-center gap-2 rounded-lg bg-volt-soft px-3 py-2.5 text-[13px] text-volt-ink">
          <span className="size-3 animate-spin rounded-full border-2 border-volt border-t-transparent" aria-hidden />
          {running ? `${model}로 사진을 살펴보는 중… 30초~1분쯤 걸려요` : '차례를 기다리는 중…'}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => useAnalysisQueue.getState().cancel()}>
            취소
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg bg-brick-soft px-3 py-2 text-[12.5px] text-brick">
          {error}
        </p>
      ) : null}

      {!running && !queued && hasKey ? (
        <Button variant={a ? 'secondary' : 'volt'} size="sm" onClick={() => useAnalysisQueue.getState().enqueue([photo.id])}>
          {a ? '다시 분석' : '이 사진 분석하기'}
        </Button>
      ) : null}

      {!a && !running && !queued ? (
        <p className="text-[12.5px] leading-relaxed text-ink-3">
          사진 한 장을 보내 방 종류·크기·마감 상태·하자를 읽고, 조명·스위치·센서·블라인드 같은 새 자리를 제안받아요. 버튼을 누를 때만 사진이 Anthropic으로 전송돼요.
        </p>
      ) : null}

      {a ? <AnalysisBody photo={photo} a={a} checked={checked} onChecked={onChecked} onAdded={onAdded} /> : null}
    </section>
  )
}

function AnalysisBody({
  photo,
  a,
  checked,
  onChecked,
  onAdded,
}: {
  photo: Photo
  a: PhotoAnalysis
  checked: Set<number>
  onChecked: (next: Set<number>) => void
  onAdded: (spotIds: Id[]) => void
}) {
  const rooms = useStore((s) => s.home.rooms)
  const spots = useStore((s) => s.home.spots)
  const room = rooms.find((r) => r.id === photo.roomId)
  const [target, setTarget] = useState<Id | 'new'>(photo.roomId ?? rooms[0]?.id ?? 'new')
  const targetRoom = room ?? rooms.find((r) => r.id === target)
  const [setKind, setSetKind] = useState(false)
  const [done, setDone] = useState<number>()

  // 이미 자리로 만든 제안은 다시 넣지 않게 표시
  const added = useMemo(() => {
    const s = new Set<number>()
    a.suggestedSpots.forEach((sg, i) => {
      if (spots.some((sp) => sp.anchors.some((an) => an.photoId === photo.id && an.u === sg.u && an.v === sg.v))) s.add(i)
    })
    return s
  }, [a, spots, photo.id])

  const selectable = a.suggestedSpots.map((_, i) => i).filter((i) => !added.has(i))
  const picked = [...checked].filter((i) => !added.has(i))

  const apply = () => {
    if (!picked.length) return
    let ids: Id[] = []
    useStore.getState().mutate((d) => {
      let roomId = room?.id ?? (target === 'new' ? undefined : target)
      if (!roomId) {
        const r = roomFromAnalysis(d, a, `${ROOM_KIND_LABEL[a.roomKind]} ${d.rooms.filter((x) => x.kind === a.roomKind).length + 1}`)
        d.rooms.push(r)
        roomId = r.id
      }
      ids = applyAnalysis(d, { photoId: photo.id, roomId, indices: picked, setRoomKind: setKind })
    })
    setDone(ids.length)
    onChecked(new Set())
    onAdded(ids)
  }

  const kindDiffers = !targetRoom || targetRoom.kind !== a.roomKind

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <Badge tone="ink">{ROOM_KIND_LABEL[a.roomKind]}</Badge>
          {a.estimatedSize ? (
            <Badge>
              약 {(a.estimatedSize.widthCm / 100).toFixed(1)} × {(a.estimatedSize.depthCm / 100).toFixed(1)} m · 천장 {a.estimatedSize.ceilingCm}cm
            </Badge>
          ) : null}
        </div>
        <p className="text-[13px] leading-relaxed text-ink-2">{a.summary}</p>
      </div>

      {a.surfaces.length ? (
        <div>
          <h3 className="mb-1 text-[12.5px] font-semibold text-ink-3">마감 상태</h3>
          <ul className="divide-y divide-line-soft rounded-lg bg-sunken/50">
            {a.surfaces.map((s, i) => (
              <li key={i} className="px-2.5 py-2 text-[12.5px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold">{SURFACE_LABEL[s.surface]}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">{s.material}</span>
                  <Badge tone={CONDITION[s.condition].tone}>{CONDITION[s.condition].label}</Badge>
                </div>
                <p className="mt-0.5 text-ink-3">{s.recommendation}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {a.issues.length ? (
        <div>
          <h3 className="mb-1 text-[12.5px] font-semibold text-ink-3">주의할 점</h3>
          <ul className="space-y-1">
            {a.issues.map((s, i) => (
              <li key={i} className="flex gap-1.5 text-[12.5px] text-brick">
                <span aria-hidden>⚠︎</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-[12.5px] font-semibold text-ink-3">제안 자리 {a.suggestedSpots.length}</h3>
          {selectable.length ? (
            <button
              type="button"
              className="text-[12px] font-medium text-volt-ink hover:underline"
              onClick={() => onChecked(picked.length === selectable.length ? new Set() : new Set(selectable))}
            >
              {picked.length === selectable.length ? '모두 해제' : '모두 선택'}
            </button>
          ) : null}
        </div>
        {a.suggestedSpots.length ? (
          <ul className="space-y-1">
            {a.suggestedSpots.map((s, i) => {
              const isAdded = added.has(i)
              return (
                <li key={i}>
                  <label className={cx('flex gap-2 rounded-lg px-2 py-1.5 text-[12.5px]', isAdded ? 'opacity-60' : 'cursor-pointer hover:bg-sunken')}>
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[var(--color-volt)]"
                      disabled={isAdded}
                      checked={isAdded || checked.has(i)}
                      onChange={(e) => {
                        const next = new Set(checked)
                        if (e.target.checked) next.add(i)
                        else next.delete(i)
                        onChecked(next)
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 font-semibold">
                        <span className="font-mono text-[11px] text-ink-3">{i + 1}</span>
                        <span aria-hidden>{CATEGORY_INFO[s.category].emoji}</span>
                        <span className="truncate">{s.name}</span>
                        <span className="ml-auto shrink-0 text-[11px] font-normal text-ink-3">
                          {isAdded ? '추가됨' : `${CATEGORY_INFO[s.category].label} · ${MOUNT_LABEL[s.mount]}`}
                        </span>
                      </span>
                      <span className="block text-ink-3">{s.rationale}</span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-[12.5px] text-ink-3">제안된 자리가 없어요.</p>
        )}
      </div>

      {selectable.length ? (
        <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-line-soft bg-surface px-4 pt-3 pb-1">
          {!room ? (
            <label className="flex flex-col gap-1 text-[12px] text-ink-2">
              자리를 넣을 방
              <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
                <option value="new">+ 새 방 만들기 (추정 크기로)</option>
              </Select>
            </label>
          ) : null}
          {kindDiffers && targetRoom ? (
            <label className="flex items-center gap-2 text-[12px] text-ink-2">
              <input type="checkbox" className="accent-[var(--color-volt)]" checked={setKind} onChange={(e) => setSetKind(e.target.checked)} />
              {targetRoom.name}의 종류를 ‘{ROOM_KIND_LABEL[a.roomKind]}’(으)로 바꾸기
            </label>
          ) : null}
          <Button variant="primary" size="sm" disabled={!picked.length} onClick={apply}>
            선택한 자리 추가 {picked.length ? `(${picked.length})` : ''}
          </Button>
        </div>
      ) : null}

      {done !== undefined ? (
        <p role="status" className="rounded-lg bg-leaf-soft px-3 py-2 text-[12.5px] text-leaf">
          자리 {done}개를 추가했어요. 위치는 대략이라{' '}
          <a href={href('/app/plan')} className="font-semibold underline">
            평면도
          </a>
          에서 맞춰 주세요.
        </p>
      ) : null}
    </div>
  )
}
