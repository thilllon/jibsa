import { useMemo, useState } from 'react'
import { Button, EmptyState, Field, Input, PageHeader, Stat, Card } from '../components/ui.tsx'
import { Gantt } from '../components/budget/Gantt.tsx'
import { TaskList } from '../components/budget/TaskList.tsx'
import { TaskPanel, taskProgress } from '../components/budget/TaskPanel.tsx'
import { PrintStyles } from '../components/budget/PrintStyles.tsx'
import { TRADE_COLOR } from '../components/budget/theme.ts'
import { downloadText, safeFileName } from '../components/budget/download.ts'
import { useEstimate } from '../components/budget/useEstimate.ts'
import { KR_HOLIDAYS, addDays, daysBetween, isValidISODate, taskDates, toIcs, weekday } from '../engine/schedule.ts'
import { formatManwon } from '../lib/util.ts'
import { navigate } from '../lib/router.ts'
import { useStore } from '../store.ts'

/** 로컬 날짜 기준 오늘 (UTC로 바꾸면 한국 새벽에 하루 밀린다) */
function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 시작일이 없을 때 제안: 2주 뒤 월요일 */
function suggestedStart(today: string): string {
  const base = addDays(today, 14)
  return addDays(base, (8 - weekday(base)) % 7)
}

const WD = '일월화수목금토'
/** "3/2(화)" */
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}(${WD[weekday(iso)]})`

export default function Schedule() {
  const { home, tasks, span } = useEstimate()
  const updateSettings = useStore((s) => s.updateSettings)
  const [selectedId, setSelectedId] = useState<string | undefined>()

  const today = localToday()
  const hasStart = isValidISODate(home.settings.startDate)
  const startISO = hasStart ? home.settings.startDate! : suggestedStart(today)
  const dates = useMemo(() => taskDates(tasks, startISO), [tasks, startISO])
  const progress = useMemo(() => Object.fromEntries(tasks.map((t) => [t.id, taskProgress(home, t)])), [tasks, home])

  if (tasks.length === 0) {
    return (
      <div>
        <PageHeader title="공정표" sub="고른 제품과 마감재로 시공 순서와 기간을 짜 드려요." />
        <EmptyState title="아직 짤 공정이 없어요" action={<Button variant="primary" onClick={() => navigate('/app/spots')}>자리별 제품 고르러 가기</Button>}>
          바닥·벽 마감재나 욕실·주방 설비, 가구를 고르면 철거부터 입주 청소까지 필요한 공정만 골라 순서대로 배치해요.
        </EmptyState>
      </div>
    )
  }

  const selected = tasks.find((t) => t.id === selectedId) ?? tasks[0]
  const first = dates[tasks[0].id].start
  const last = tasks.reduce((m, t) => (dates[t.id].end > m ? dates[t.id].end : m), first)
  const calendarDays = daysBetween(first, last) + 1
  const moveIn = addDays(last, 1)
  const totalCost = tasks.reduce((s, t) => s + t.cost, 0)
  const holidaysIn = Object.entries(KR_HOLIDAYS).filter(([d]) => d >= first && d <= last)
  const doneChecks = tasks.reduce((s, t) => s + Math.round(taskProgress(home, t) * t.checklist.length), 0)
  const allChecks = tasks.reduce((s, t) => s + t.checklist.length, 0)

  const exportIcs = () =>
    downloadText(`${safeFileName(home.name)}_공정표.ics`, toIcs(tasks, startISO, home.name), 'text/calendar;charset=utf-8')

  return (
    <div className="flex flex-col gap-4">
      <PrintStyles />
      <PageHeader
        title="공정표"
        sub="철거 → 설비 → 전기 → 목공 → 타일 → 도장 → 도배 → 바닥 → 설치 → 가구 → IoT → 청소. 일요일과 공휴일은 쉬어요."
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Button onClick={exportIcs} aria-label="공정표를 캘린더 파일(.ics)로 내려받기">
              <span aria-hidden>📅</span> 캘린더(.ics)
            </Button>
            <Button onClick={() => window.print()} aria-label="공정표 인쇄">
              <span aria-hidden>🖨</span> 인쇄
            </Button>
          </div>
        }
      />

      <Card className="print-break-avoid print-flat flex flex-wrap items-end gap-x-6 gap-y-4 p-4">
        <Field label="공사 시작일" hint={hasStart ? undefined : '아직 안 정했어요. 제안 날짜로 보여 드려요.'} className="no-print">
          <Input
            type="date"
            value={startISO}
            onChange={(e) => {
              if (isValidISODate(e.target.value)) updateSettings({ startDate: e.target.value })
            }}
          />
        </Field>
        <Stat label="작업일" value={`${span}일`} sub={`달력으로 ${calendarDays}일`} />
        <Stat label="공사 기간" value={`${md(first)} ~ ${md(last)}`} sub={first.slice(0, 4) === last.slice(0, 4) ? `${first.slice(0, 4)}년` : `${first.slice(0, 4)}~${last.slice(0, 4)}년`} />
        <Stat label="입주 가능" value={md(moveIn)} sub="마지막 공정 다음 날" tone="leaf" />
        <Stat label="공사비 합" value={formatManwon(totalCost)} sub={`점검 ${doneChecks}/${allChecks}`} />
      </Card>

      {holidaysIn.length > 0 && (
        <p className="text-[12.5px] text-ink-3">
          기간 안 공휴일: {holidaysIn.map(([d, name]) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} ${name}`).join(', ')}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div className="hidden md:block print:block">
            <Gantt tasks={tasks} startISO={startISO} selectedId={selected.id} onSelect={setSelectedId} progress={progress} today={today} />
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-ink-3" aria-hidden>
              {tasks.map((t) => (
                <span key={t.id} className="inline-flex items-center gap-1">
                  <i className="inline-block size-2 rounded-sm" style={{ background: TRADE_COLOR[t.trade] }} />
                  {t.name}
                </span>
              ))}
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2 rounded-sm border border-brick/40 bg-brick-soft" /> 일요일·공휴일
              </span>
            </div>
          </div>
          <div className="md:hidden print:hidden">
            <TaskList tasks={tasks} dates={dates} selectedId={selected.id} onSelect={setSelectedId} progress={progress} />
          </div>
        </div>
        <div className="xl:sticky xl:top-4 xl:self-start">
          <TaskPanel home={home} task={selected} dates={dates[selected.id]} tasks={tasks} />
        </div>
      </div>

      <p className="text-[12px] leading-relaxed text-ink-3">
        기간은 한 팀이 한 공정씩 이어서 한다고 보고 면적·개수로 어림했어요(도배 80㎡/일, 바닥 40㎡/일, 타일 15㎡/일 등). 토요일은 작업일로 셌어요. 공사 가능 요일·시간은 관리규약을 꼭 확인하세요.
      </p>
    </div>
  )
}
