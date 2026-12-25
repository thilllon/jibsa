import { useMemo } from 'react'
import { Badge, Button, Card, EmptyState, Stat, cx } from '../components/ui.tsx'
import { BudgetBar } from '../components/budget/BudgetBar.tsx'
import { MiniPlan, MiniPlanLegend } from '../components/budget/MiniPlan.tsx'
import { RoomCards } from '../components/budget/RoomCards.tsx'
import { WorkflowStrip, type WorkflowStep } from '../components/budget/WorkflowStrip.tsx'
import { iotDeviceCount, nextSteps, roomProgress, type NextStep } from '../components/budget/overview.ts'
import { useEstimate } from '../components/budget/useEstimate.ts'
import { checkNetwork } from '../engine/iot.ts'
import { formatManwon } from '../lib/util.ts'
import { href, navigate } from '../lib/router.ts'
import { useStore } from '../store.ts'

const STEP_TONE: Record<NextStep['tone'], string> = {
  brick: 'bg-brick',
  oak: 'bg-oak',
  volt: 'bg-volt',
  neutral: 'bg-ink-3',
}

export default function Overview() {
  const { home, totals, undecided, tasks, span } = useEstimate()
  const select = useStore((s) => s.select)

  const rooms = useMemo(() => roomProgress(home, totals.byRoom), [home, totals.byRoom])
  const issues = useMemo(() => checkNetwork(home).filter((i) => i.level !== 'info').length, [home])
  const devices = iotDeviceCount(home)
  const expected = totals.total + totals.undecidedEstimate
  const budget = home.settings.budget
  const spotCount = home.spots.length
  const decided = spotCount - totals.undecidedCount
  const share = spotCount ? decided / spotCount : 0
  const pyeong = home.areaM2 ? Math.round((home.areaM2 / 3.3058) * 10) / 10 : 0

  const steps = useMemo(
    () => nextSteps(home, { undecided, networkIssues: issues, expected, hasTasks: tasks.length > 0 }),
    [home, undecided, issues, expected, tasks.length],
  )

  const workflow: WorkflowStep[] = [
    { n: 1, label: '사진', path: '/app/photos', status: `${home.photos.length}장`, done: home.photos.length > 0 },
    { n: 2, label: '평면도', path: '/app/plan', status: `방 ${home.rooms.length}개`, done: home.rooms.length > 0 },
    { n: 3, label: '자리별 제품', path: '/app/spots', status: spotCount ? `${decided}/${spotCount} 결정` : '자리 없음', done: spotCount > 0 && decided === spotCount },
    { n: 4, label: 'IoT', path: '/app/iot', status: devices ? `기기 ${devices}개${issues ? ` · 점검 ${issues}` : ''}` : '기기 없음', done: devices > 0 && issues === 0 },
    { n: 5, label: '견적·공정', path: '/app/budget', status: tasks.length ? `${formatManwon(expected)} · ${span}일` : '아직 없음', done: tasks.length > 0 && totals.undecidedCount === 0 },
  ]

  const openRoom = (roomId: string) => {
    select({ roomId })
    navigate('/app/spots')
  }

  return (
    <div className="flex flex-col gap-5">
      {home.id === 'home_demo' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-oak-soft px-4 py-3 text-[13.5px] text-oak-ink">
          <span>
            <strong className="font-semibold">데모 집을 보고 있어요</strong> — 마음껏 바꿔 봐도 괜찮아요. 내 집은 설정에서 새로 시작할 수 있어요.
          </span>
          <Button size="sm" variant="primary" onClick={() => navigate('/app/settings')}>
            내 집 시작하기
          </Button>
        </div>
      )}

      {/* 대표 카드 */}
      <Card className="grid gap-5 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <p className="text-[12px] font-medium text-ink-3">한눈에</p>
            <h1 className="mt-0.5 text-[24px] leading-tight font-bold tracking-tight break-keep">{home.name}</h1>
            <p className="mt-1 text-sm text-ink-3">
              {home.areaM2 ? `전용 ${home.areaM2}㎡ (약 ${pyeong}평)` : '면적 미입력'} · 방 {home.rooms.length}개 · 자리 {spotCount}곳
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Stat label="자리 결정률" value={spotCount ? `${Math.round(share * 100)}%` : '—'} sub={spotCount ? `${decided}/${spotCount}곳` : '자리를 만들어 주세요'} />
            <Stat label="사진" value={`${home.photos.length}장`} sub={home.photos.length ? `방 ${new Set(home.photos.map((p) => p.roomId).filter(Boolean)).size}곳에 연결` : '아직 없음'} />
            <Stat label="IoT 기기" value={`${devices}개`} sub={issues ? `점검 ${issues}건` : devices ? '네트워크 이상 없음' : '아직 없음'} tone={issues ? 'brick' : undefined} />
            <Stat label="공사 기간" value={tasks.length ? `${span}일` : '—'} sub={tasks.length ? `공정 ${tasks.length}개 · 작업일` : '공정 없음'} />
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[12px] font-medium text-ink-3">예상 총액</span>
              <span className={cx('text-lg font-bold tabular-nums', budget > 0 && expected > budget && 'text-brick')}>
                {formatManwon(expected)}
                {budget > 0 && <span className="ml-1 text-[12px] font-normal text-ink-3">/ 예산 {formatManwon(budget)}</span>}
              </span>
            </div>
            <BudgetBar className="mt-1.5" decided={totals.total} pending={totals.undecidedEstimate} budget={budget} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <MiniPlan rooms={rooms} onRoom={openRoom} className="aspect-[4/3] w-full rounded-lg bg-grid p-1" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <MiniPlanLegend />
            <a href={href('/app/plan')} className="text-[12px] font-medium text-ink-2 underline-offset-2 hover:underline">
              평면도 열기 →
            </a>
          </div>
        </div>
      </Card>

      <WorkflowStrip steps={workflow} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="next-title">
          <h2 id="next-title" className="mb-2 font-semibold">
            다음에 할 일
          </h2>
          {steps.length === 0 ? (
            <Card className="p-4 text-sm text-ink-3">지금은 할 일이 없어요. 견적과 공정표를 확인해 보세요.</Card>
          ) : (
            <Card>
              <ul>
                {steps.map((s) => (
                  <li key={s.id} className="border-b border-line-soft last:border-b-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (s.select) select(s.select)
                        navigate(s.path)
                      }}
                      className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left hover:bg-sunken/60"
                    >
                      <i aria-hidden className={cx('mt-1.5 size-2 shrink-0 rounded-full', STEP_TONE[s.tone])} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-medium break-keep">{s.title}</span>
                        {s.detail && <span className="block text-[12px] text-ink-3">{s.detail}</span>}
                      </span>
                      <Badge className="mt-0.5 shrink-0">{s.cta} →</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>

        <section aria-labelledby="rooms-title">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="rooms-title" className="font-semibold">
              방별
            </h2>
            {rooms.length > 0 && <span className="text-[12px] text-ink-3">누르면 자리별 제품으로 가요</span>}
          </div>
          {rooms.length === 0 ? (
            <EmptyState title="아직 방이 없어요" action={<Button variant="primary" onClick={() => navigate('/app/plan')}>평면도 그리기</Button>}>
              평면도에서 방을 그리거나, 사진을 올리고 AI 분석으로 방을 만들어 보세요.
            </EmptyState>
          ) : (
            <RoomCards home={home} rooms={rooms} />
          )}
        </section>
      </div>
    </div>
  )
}
