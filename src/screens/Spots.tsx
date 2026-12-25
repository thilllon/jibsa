import { useEffect, useMemo, useState } from 'react'
import type { Id, Product, Spot } from '../types.ts'
import { SPOT_STATUS_LABEL } from '../lib/labels.ts'
import { useAllProducts, useStore } from '../store.ts'
import { useQuery, navigate } from '../lib/router.ts'
import { formatManwon } from '../lib/util.ts'
import { Button, EmptyState, Input, PageHeader, Segmented, Select, cx } from '../components/ui.tsx'
import { DemoLoadButton } from '../components/DemoLoadButton.tsx'
import { SpotInspector } from '../components/SpotInspector.tsx'
import { spotProductCost } from '../engine/bom.ts'
import { SpotCard, StatusBadge } from '../components/catalog/SpotCard.tsx'
import { AddSpotDialog } from '../components/catalog/AddSpotDialog.tsx'
import { Chip } from '../components/catalog/ProductFilterBar.tsx'
import { groupSpots, matchesQuery, spotHaystack, spotProgress, type SpotGroupBy } from '../components/catalog/logic.ts'

const STATUSES = Object.keys(SPOT_STATUS_LABEL) as Spot['status'][]

/** 자리별 제품 보드: 집 구석구석 자리마다 후보를 비교하고 하나씩 결정한다 */
export default function Spots() {
  const rooms = useStore((s) => s.home.rooms)
  const spots = useStore((s) => s.home.spots)
  const home = useStore((s) => s.home)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const mutate = useStore((s) => s.mutate)
  const updateSpot = useStore((s) => s.updateSpot)
  const products = useAllProducts()
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms])

  const query = useQuery()
  const [roomFilter, setRoomFilter] = useState<Id | 'all'>(() => query.get('room') ?? 'all')
  const [groupBy, setGroupBy] = useState<SpotGroupBy>('room')
  const [statuses, setStatuses] = useState<Spot['status'][]>([])
  const [search, setSearch] = useState('')
  const [checked, setChecked] = useState<Set<Id>>(new Set())
  // 자리 추가 창: false = 닫힘, string = 기본 방
  const [adding, setAdding] = useState<false | { roomId?: Id }>(false)
  const [dragOver, setDragOver] = useState<string | null>(null)

  // ?spot=… 으로 들어오면 그 자리를 연다
  const spotParam = query.get('spot')
  useEffect(() => {
    if (spotParam) select({ ...useStore.getState().selection, spotId: spotParam })
  }, [spotParam, select])

  const openId = selection.spotId && spots.some((s) => s.id === selection.spotId) ? selection.spotId : undefined
  const open = (id: Id) => {
    const sp = useStore.getState().home.spots.find((s) => s.id === id)
    select({ roomId: sp?.roomId, spotId: id })
  }
  const close = () => select({ ...selection, spotId: undefined })

  // Esc로 패널 닫기 (입력 중일 때는 제외)
  useEffect(() => {
    if (!openId) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.key !== 'Escape' || t?.closest('input, textarea, select, [role="dialog"]')) return
      select({ ...useStore.getState().selection, spotId: undefined })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId, select])

  const effectiveRoom = roomFilter !== 'all' && roomById.has(roomFilter) ? roomFilter : 'all'
  const filtered = useMemo(
    () =>
      spots.filter((s) => {
        if (effectiveRoom !== 'all' && s.roomId !== effectiveRoom) return false
        if (statuses.length && !statuses.includes(s.status)) return false
        if (search.trim() && !matchesQuery(spotHaystack(s, roomById.get(s.roomId), byId.get(s.chosenProductId ?? '')), search)) return false
        return true
      }),
    [spots, effectiveRoom, statuses, search, roomById, byId],
  )

  const progress = spotProgress(filtered)
  const costOf = (s: Spot) => {
    const p = byId.get(s.chosenProductId ?? '')
    return p ? spotProductCost(home, p, s).cost : 0
  }
  const total = filtered.reduce((sum, s) => sum + costOf(s), 0)
  const groups = useMemo(() => groupSpots(filtered, groupBy, rooms), [filtered, groupBy, rooms])
  const visibleChecked = [...checked].filter((id) => filtered.some((s) => s.id === id))

  function toggleCheck(id: Id) {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function bulkStatus(status: Spot['status']) {
    const ids = new Set(visibleChecked)
    mutate((h) => {
      for (const s of h.spots) if (ids.has(s.id)) s.status = status
    })
    setChecked(new Set())
  }

  const candidatesOf = (s: Spot): Product[] => s.candidates.map((id) => byId.get(id)).filter((p): p is Product => !!p)

  const renderCard = (s: Spot, opts?: { draggable?: boolean; compact?: boolean }) => (
    <SpotCard
      key={s.id}
      spot={s}
      chosen={byId.get(s.chosenProductId ?? '')}
      candidates={candidatesOf(s)}
      roomName={groupBy === 'room' ? undefined : roomById.get(s.roomId)?.name}
      active={s.id === openId}
      checked={checked.has(s.id)}
      onOpen={() => open(s.id)}
      onToggleCheck={() => toggleCheck(s.id)}
      draggable={opts?.draggable}
      compact={opts?.compact}
    />
  )

  // ───── 빈 집 ─────
  if (!rooms.length) {
    return (
      <div>
        <PageHeader title="자리별 제품" sub="집 구석구석, 자리마다 들어갈 제품을 비교하고 결정해요" />
        <EmptyState
          title="아직 방이 없어요"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => navigate('/app/photos')}>
                📷 사진으로 시작
              </Button>
              <Button onClick={() => navigate('/app/plan')}>📐 평면도 그리기</Button>
              <DemoLoadButton variant="ghost" />
            </div>
          }
        >
          사진을 올리거나 평면도에 방을 그리면, 방마다 조명·가구·스위치 같은 자리를 만들 수 있어요.
        </EmptyState>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="자리별 제품"
        sub="자리마다 후보를 모아 비교하고, 하나씩 결정해요"
        actions={
          <Button variant="primary" onClick={() => setAdding({})}>
            + 자리 추가
          </Button>
        }
      />

      <div className="flex items-start gap-5">
        <div className="min-w-0 flex-1">
          {/* 진행률 */}
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-surface px-4 py-3 shadow-card">
            <div className="flex min-w-48 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="font-semibold">결정 진행률</span>
                <span className="text-ink-3">
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-sunken"
                role="progressbar"
                aria-label="결정 진행률"
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.done}
              >
                <div className="h-full rounded-full bg-leaf transition-[width]" style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
              </div>
            </div>
            <div className="flex flex-col">
              <span className="text-[12px] text-ink-3">고른 제품 합계</span>
              <span className="text-[18px] font-bold tracking-tight">{formatManwon(total)}</span>
            </div>
          </div>

          {/* 도구줄 */}
          <div className="mb-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Select aria-label="방 거르기" value={effectiveRoom} onChange={(e) => setRoomFilter(e.target.value)}>
                <option value="all">모든 방</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({spots.filter((s) => s.roomId === r.id).length})
                  </option>
                ))}
              </Select>
              <Segmented
                value={groupBy}
                onChange={setGroupBy}
                options={[
                  { value: 'room', label: '방' },
                  { value: 'category', label: '카테고리' },
                  { value: 'status', label: '상태' },
                ]}
              />
              <Input type="search" aria-label="자리 검색" placeholder="자리·제품 검색" value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-0 flex-1 basis-40" />
            </div>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="상태 거르기">
              <Chip active={!statuses.length} onClick={() => setStatuses([])}>
                전체
              </Chip>
              {STATUSES.map((st) => (
                <Chip
                  key={st}
                  active={statuses.includes(st)}
                  count={spots.filter((s) => s.status === st && (effectiveRoom === 'all' || s.roomId === effectiveRoom)).length}
                  onClick={() => setStatuses((xs) => (xs.includes(st) ? xs.filter((x) => x !== st) : [...xs, st]))}
                >
                  {SPOT_STATUS_LABEL[st]}
                </Chip>
              ))}
            </div>
          </div>

          {/* 일괄 작업 */}
          {visibleChecked.length ? (
            <div className="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-ink px-3 py-2 text-paper shadow-pop" role="region" aria-label="선택한 자리 일괄 작업">
              <span className="text-[13px] font-semibold">{visibleChecked.length}개 선택</span>
              <Select
                aria-label="선택한 자리 상태 바꾸기"
                value=""
                onChange={(e) => e.target.value && bulkStatus(e.target.value as Spot['status'])}
                className="h-8! text-[13px]!"
              >
                <option value="">상태 바꾸기…</option>
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {SPOT_STATUS_LABEL[st]}
                  </option>
                ))}
              </Select>
              <button type="button" className="ml-auto rounded-md px-2 py-1 text-[13px] hover:bg-ink-2" onClick={() => setChecked(new Set(filtered.map((s) => s.id)))}>
                전체 선택
              </button>
              <button type="button" className="rounded-md px-2 py-1 text-[13px] hover:bg-ink-2" onClick={() => setChecked(new Set())}>
                선택 해제
              </button>
            </div>
          ) : null}

          {/* 보드 */}
          {!spots.length ? (
            <EmptyState
              title="아직 자리가 없어요"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" onClick={() => setAdding({})}>
                    + 자리 추가
                  </Button>
                  <Button onClick={() => navigate('/app/photos')}>📷 사진에서 제안 받기</Button>
                </div>
              }
            >
              "거실 천장 조명", "현관 도어록"처럼 무언가 들어갈 자리를 만들고, 자리마다 후보 제품을 모아 비교해요.
            </EmptyState>
          ) : !filtered.length ? (
            <EmptyState
              title="조건에 맞는 자리가 없어요"
              action={
                <Button
                  onClick={() => {
                    setStatuses([])
                    setSearch('')
                    setRoomFilter('all')
                  }}
                >
                  필터 지우기
                </Button>
              }
            />
          ) : groupBy === 'status' ? (
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
              {groups.map((g) => {
                const st = g.key as Spot['status']
                return (
                  <section
                    key={g.key}
                    aria-label={SPOT_STATUS_LABEL[st]}
                    onDragOver={(e) => {
                      if (!e.dataTransfer.types.includes('text/x-jibsa-spot')) return
                      e.preventDefault()
                      setDragOver(g.key)
                    }}
                    onDragLeave={() => setDragOver((k) => (k === g.key ? null : k))}
                    onDrop={(e) => {
                      const id = e.dataTransfer.getData('text/x-jibsa-spot')
                      setDragOver(null)
                      if (id) updateSpot(id, { status: st })
                    }}
                    className={cx('flex w-60 shrink-0 flex-col gap-2 rounded-xl bg-sunken/60 p-2', dragOver === g.key && 'ring-2 ring-volt')}
                  >
                    <h2 className="flex items-center justify-between px-1 pt-0.5">
                      <StatusBadge status={st} />
                      <span className="text-[12px] text-ink-3">{g.spots.length}</span>
                    </h2>
                    {g.spots.map((s) => renderCard(s, { draggable: true, compact: true }))}
                    {!g.spots.length ? <p className="px-1 py-4 text-center text-[12px] text-ink-3">여기로 끌어다 놓기</p> : null}
                  </section>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((g) => {
                const sum = g.spots.reduce((acc, s) => acc + costOf(s), 0)
                const p = spotProgress(g.spots)
                return (
                  <section key={g.key} aria-labelledby={`grp-${g.key}`}>
                    <div className="mb-2 flex items-baseline gap-2">
                      <h2 id={`grp-${g.key}`} className="text-[15px] font-bold">
                        {g.emoji ? <span aria-hidden>{g.emoji} </span> : null}
                        {g.label}
                      </h2>
                      <span className="text-[12px] text-ink-3">
                        {p.done}/{p.total} 결정{sum ? ` · ${formatManwon(sum)}` : ''}
                      </span>
                      {groupBy === 'room' && g.key !== '_none' ? (
                        <button
                          type="button"
                          className="ml-auto rounded-md px-1.5 py-0.5 text-[12px] text-ink-3 hover:bg-sunken hover:text-ink"
                          onClick={() => setAdding({ roomId: g.key })}
                        >
                          + 이 방에 추가
                        </button>
                      ) : null}
                    </div>
                    <div className={cx('grid gap-2.5', openId ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6')}>
                      {g.spots.map((s) => renderCard(s))}
                    </div>
                  </section>
                )
              })}
            </div>
          )}
        </div>

        {/* 자리 상세: 넓은 화면은 오른쪽 패널, 좁은 화면은 아래 시트 */}
        {openId ? (
          <>
            <button type="button" aria-label="자리 패널 닫기" className="fixed inset-0 z-40 bg-ink/30 lg:hidden" onClick={close} tabIndex={-1} />
            <aside
              aria-label="자리 상세"
              className="fixed inset-x-0 bottom-0 z-40 max-h-[82dvh] overflow-y-auto rounded-t-2xl bg-paper shadow-pop lg:sticky lg:inset-auto lg:top-5 lg:z-auto lg:max-h-[calc(100dvh-2.5rem)] lg:w-[360px] lg:shrink-0 lg:rounded-2xl"
            >
              <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line lg:hidden" aria-hidden />
              <SpotInspector spotId={openId} onClose={close} />
            </aside>
          </>
        ) : null}
      </div>

      {adding ? (
        <AddSpotDialog
          defaultRoomId={adding.roomId ?? (effectiveRoom !== 'all' ? effectiveRoom : selection.roomId)}
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false)
            open(id)
          }}
        />
      ) : null}
    </div>
  )
}
