import { useCallback, useEffect, useState } from 'react'
import type { Id } from '../types.ts'
import { useStore } from '../store.ts'
import { useQuery } from '../lib/router.ts'
import { Button, EmptyState, cx } from '../components/ui.tsx'
import { DemoLoadButton } from '../components/DemoLoadButton.tsx'
import { SpotInspector } from '../components/SpotInspector.tsx'
import { PlanCanvas } from '../components/plan/PlanCanvas.tsx'
import { Toolbar } from '../components/plan/Toolbar.tsx'
import { RoomInspector } from '../components/plan/RoomInspector.tsx'
import { OpeningInspector } from '../components/plan/OpeningInspector.tsx'
import { PlanSummary } from '../components/plan/PlanSummary.tsx'
import { DEFAULT_LAYERS, TOOLS, type Layers, type Tool } from '../components/plan/constants.ts'

const LAYERS_KEY = 'jibsa:plan-layers'

function loadLayers(): Layers {
  try {
    const raw = localStorage.getItem(LAYERS_KEY)
    if (raw) return { ...DEFAULT_LAYERS, ...(JSON.parse(raw) as Partial<Layers>) }
  } catch {
    // 저장된 값이 깨졌으면 기본값
  }
  return DEFAULT_LAYERS
}

/** 평면도 편집기: 왼쪽 캔버스 + 오른쪽 사이드바(모바일은 아래 시트) */
export default function Plan() {
  const rooms = useStore((s) => s.home.rooms)
  const openings = useStore((s) => s.home.openings)
  const spots = useStore((s) => s.home.spots)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)

  const [tool, setTool] = useState<Tool>('select')
  const [layers, setLayersState] = useState<Layers>(loadLayers)
  const [openingIdRaw, setOpeningId] = useState<Id | undefined>()
  const [fitNonce, setFitNonce] = useState(0)
  const [focusRoom, setFocusRoom] = useState<{ id: Id; n: number } | undefined>()
  const [sheetOpen, setSheetOpen] = useState(false)

  const setLayers = useCallback((l: Layers) => {
    setLayersState(l)
    try {
      localStorage.setItem(LAYERS_KEY, JSON.stringify(l))
    } catch {
      // 저장 못 해도 화면 동작에는 지장 없음
    }
  }, [])

  // 다른 화면에서 #/app/plan?room=… / ?spot=… 로 들어오면 그 대상을 고른다
  const query = useQuery()
  const qRoom = query.get('room')
  const qSpot = query.get('spot')
  useEffect(() => {
    const { home } = useStore.getState()
    if (qSpot) {
      const s = home.spots.find((x) => x.id === qSpot)
      if (s) {
        select({ roomId: s.roomId, spotId: s.id })
        setFocusRoom({ id: s.roomId, n: Date.now() })
      }
    } else if (qRoom && home.rooms.some((r) => r.id === qRoom)) {
      select({ roomId: qRoom })
      setFocusRoom({ id: qRoom, n: Date.now() })
    }
  }, [qRoom, qSpot, select])

  const spot = selection.spotId ? spots.find((s) => s.id === selection.spotId) : undefined
  const opening = !spot && openingIdRaw ? openings.find((o) => o.id === openingIdRaw) : undefined
  const openingId = opening?.id
  const room = !spot && !opening && selection.roomId ? rooms.find((r) => r.id === selection.roomId) : undefined
  const panelKey = spot ? `s:${spot.id}` : opening ? `o:${opening.id}` : room ? `r:${room.id}` : 'none'

  // 무언가 고르면 모바일 시트를 연다
  useEffect(() => {
    if (panelKey !== 'none') setSheetOpen(true)
  }, [panelKey])

  const clear = useCallback(() => {
    setOpeningId(undefined)
    select({})
  }, [select])

  const pickRoom = (id: Id) => {
    setOpeningId(undefined)
    select({ roomId: id })
    setFocusRoom({ id, n: Date.now() })
  }

  const empty = rooms.length === 0
  const drawing = tool === 'rect' || tool === 'polygon'
  const toolInfo = TOOLS.find((t) => t.id === tool)!

  const panelTitle = spot ? spot.name : opening ? '문·창' : room ? room.name : '평면 요약'

  return (
    <div className="flex flex-col gap-3 pb-20 md:h-[calc(100dvh-2.5rem)] md:flex-row md:pb-0">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5" aria-label="평면도">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-[20px] font-bold tracking-tight">평면도</h1>
          <Toolbar tool={tool} setTool={setTool} layers={layers} setLayers={setLayers} onAfterHistory={() => setOpeningId(undefined)} />
        </div>
        <div className="relative h-[62dvh] min-h-[320px] md:h-auto md:min-h-0 md:flex-1">
          <PlanCanvas
            tool={tool}
            setTool={setTool}
            layers={layers}
            openingId={openingId}
            setOpeningId={setOpeningId}
            fitNonce={fitNonce}
            focusRoomId={focusRoom}
          />
          {empty && !drawing ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
              <div className="pointer-events-auto w-full max-w-sm rounded-xl bg-surface/95 shadow-pop backdrop-blur">
                <EmptyState
                  title="아직 방이 없어요"
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="primary" onClick={() => setTool('rect')}>
                        사각형 방 그리기
                      </Button>
                      <DemoLoadButton onLoaded={() => setFitNonce((n) => n + 1)} />
                    </div>
                  }
                >
                  방을 하나씩 그리거나, 84㎡ 데모 아파트로 먼저 둘러봐요. 사진 분석으로 방을 만들 수도 있어요.
                </EmptyState>
              </div>
            </div>
          ) : null}
          {empty && drawing ? (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-lg bg-ink px-3 py-1.5 text-[12.5px] text-paper shadow-pop">{toolInfo.hint}</div>
          ) : null}
        </div>
        <p className="hidden text-[12px] text-ink-3 md:block" aria-live="polite">
          <b className="font-semibold text-ink-2">{toolInfo.label}</b> · {toolInfo.hint}
        </p>
      </section>

      <aside
        aria-label="평면도 상세"
        className={cx(
          'fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-2xl bg-surface shadow-pop transition-[max-height] duration-200',
          sheetOpen ? 'max-h-[55dvh]' : 'max-h-14',
          'md:static md:z-auto md:max-h-none md:w-[340px] md:shrink-0 md:rounded-xl md:shadow-card',
        )}
      >
        <button
          type="button"
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen((o) => !o)}
          className="flex h-14 shrink-0 items-center gap-3 px-4 text-left md:hidden"
        >
          <span aria-hidden className="h-1 w-8 rounded-full bg-line" />
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{panelTitle}</span>
          <span className="text-[12px] text-ink-3">{sheetOpen ? '접기' : '펼치기'}</span>
        </button>
        <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain', !sheetOpen && 'hidden md:block')}>
          {spot ? (
            <SpotInspector key={spot.id} spotId={spot.id} onClose={clear} />
          ) : opening ? (
            <OpeningInspector key={opening.id} opening={opening} room={rooms.find((r) => r.id === opening.roomId)} onClose={clear} />
          ) : room ? (
            <RoomInspector
              key={room.id}
              room={room}
              onClose={clear}
              onSelectOpening={(id) => setOpeningId(id)}
              onAddSpot={() => setTool('spot')}
            />
          ) : (
            <PlanSummary onPickRoom={pickRoom} />
          )}
        </div>
      </aside>
    </div>
  )
}
