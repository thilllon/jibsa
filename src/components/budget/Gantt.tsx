import { useMemo } from 'react'
import type { Id, ScheduleTask } from '../../types.ts'
import { KR_HOLIDAYS, addDays, daysBetween, isOffDay, taskDates, weekday } from '../../engine/schedule.ts'
import { formatManwon } from '../../lib/util.ts'
import { cx } from '../ui.tsx'
import { TRADE_COLOR } from './theme.ts'

const COL = 30
const LABEL_W = 168
const ROW_H = 40
const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const OFF_BG = 'repeating-linear-gradient(135deg, rgb(194 70 46 / 0.10) 0 3px, transparent 3px 7px)'

/**
 * 간트 차트. 열 = 달력 날짜(일요일·공휴일은 빗금), 행 = 공정.
 * 막대는 작업일만 진하게 칠하고 쉬는 날은 옅게 이어서, "왜 기간이 늘었는지" 보이게 한다.
 */
export function Gantt({
  tasks,
  startISO,
  selectedId,
  onSelect,
  progress,
  today,
}: {
  tasks: ScheduleTask[]
  startISO: string
  selectedId?: Id
  onSelect: (id: Id) => void
  /** 공정 id → 체크 완료 비율 0~1 */
  progress: Record<Id, number>
  today: string
}) {
  const dates = useMemo(() => taskDates(tasks, startISO), [tasks, startISO])
  const end = tasks.reduce((m, t) => (dates[t.id].end > m ? dates[t.id].end : m), startISO)
  const n = daysBetween(startISO, end) + 1
  const days = useMemo(() => Array.from({ length: n }, (_, i) => addDays(startISO, i)), [startISO, n])
  const width = n * COL

  // 달 머리줄: 같은 달이 이어지는 구간
  const months: { label: string; from: number; span: number }[] = []
  days.forEach((d, i) => {
    const label = `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월`
    const last = months[months.length - 1]
    if (last && last.label === label) last.span++
    else months.push({ label, from: i, span: 1 })
  })

  const todayIdx = daysBetween(startISO, today)

  return (
    <div className="print-overflow-visible overflow-x-auto rounded-xl bg-surface shadow-card print-flat">
      <div className="relative" style={{ width: LABEL_W + width }}>
        {/* 머리줄 */}
        <div className="sticky top-0 z-20 flex border-b border-line bg-surface">
          <div className="sticky left-0 z-30 shrink-0 border-r border-line bg-surface px-3 py-1.5 text-[12px] font-semibold text-ink-2" style={{ width: LABEL_W }}>
            공정
            <div className="font-normal text-ink-3">{n}일 (달력)</div>
          </div>
          <div style={{ width }}>
            <div className="relative h-5 border-b border-line-soft">
              {months.map((m) => (
                <div key={m.label} className="absolute top-0 truncate border-l border-line-soft pl-1 text-[11px] font-medium text-ink-2" style={{ left: m.from * COL, width: m.span * COL }}>
                  {m.label}
                </div>
              ))}
            </div>
            <div className="flex">
              {days.map((d) => {
                const wd = weekday(d)
                const hol = KR_HOLIDAYS[d]
                const off = isOffDay(d)
                return (
                  <div
                    key={d}
                    title={hol ? `${d} ${hol}` : d}
                    className={cx('flex flex-col items-center py-0.5 text-[10.5px] leading-tight', off ? 'text-brick' : wd === 6 ? 'text-blueprint' : 'text-ink-3')}
                    style={{ width: COL }}
                  >
                    <span className="font-medium">{Number(d.slice(8, 10))}</span>
                    <span>{hol ? '휴' : WEEK[wd]}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* 본문 */}
        <div className="relative">
          {/* 쉬는 날 음영 */}
          <div className="pointer-events-none absolute inset-y-0 flex" style={{ left: LABEL_W, width }} aria-hidden>
            {days.map((d) => (
              <div
                key={d}
                style={{ width: COL, background: isOffDay(d) ? OFF_BG : undefined }}
                className={cx('h-full border-r border-line-soft/60', !isOffDay(d) && weekday(d) === 6 && 'bg-sunken/40')}
              />
            ))}
          </div>
          {todayIdx >= 0 && todayIdx < n && (
            <div className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-volt" style={{ left: LABEL_W + todayIdx * COL + COL / 2 }} title="오늘" aria-hidden />
          )}

          <ul>
            {tasks.map((t) => {
              const d = dates[t.id]
              const from = daysBetween(startISO, d.start)
              const span = daysBetween(d.start, d.end) + 1
              const color = TRADE_COLOR[t.trade]
              const selected = t.id === selectedId
              const p = progress[t.id] ?? 0
              return (
                <li key={t.id} className={cx('relative flex border-b border-line-soft', selected && 'bg-oak-soft/40')} style={{ height: ROW_H }}>
                  <button
                    type="button"
                    onClick={() => onSelect(t.id)}
                    aria-pressed={selected}
                    aria-label={`${t.name}, ${d.start}부터 ${d.end}까지 작업일 ${t.days}일, ${formatManwon(t.cost)}`}
                    className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-line bg-surface px-3 text-left hover:bg-sunken"
                    style={{ width: LABEL_W }}
                  >
                    <i aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-medium">{t.name}</span>
                      <span className="block text-[11px] text-ink-3">
                        {t.days}일{p > 0 ? ` · ${Math.round(p * 100)}% 점검` : ''}
                      </span>
                    </span>
                  </button>
                  <div className="relative" style={{ width }}>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden
                      onClick={() => onSelect(t.id)}
                      className={cx('absolute top-2 bottom-2 flex overflow-hidden rounded-md', selected ? 'ring-2 ring-ink' : 'hover:ring-2 hover:ring-ink/40')}
                      style={{ left: from * COL + 2, width: span * COL - 4, background: `${color}33` }}
                    >
                      {Array.from({ length: span }, (_, i) => {
                        const day = addDays(d.start, i)
                        return <span key={day} className="h-full shrink-0" style={{ width: COL, background: isOffDay(day) ? 'transparent' : color }} />
                      })}
                      {p > 0 && <span className="absolute inset-x-0 bottom-0 h-1 bg-white/70" style={{ width: `${p * 100}%` }} />}
                      {span * COL > 90 && t.cost > 0 && <span className="absolute inset-0 flex items-center px-2 text-[11px] font-semibold text-white drop-shadow-sm">{formatManwon(t.cost)}</span>}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
