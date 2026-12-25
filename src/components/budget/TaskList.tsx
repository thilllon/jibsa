import type { Id, ScheduleTask } from '../../types.ts'
import type { TaskDates } from '../../engine/schedule.ts'
import { formatManwon } from '../../lib/util.ts'
import { cx } from '../ui.tsx'
import { TRADE_COLOR } from './theme.ts'

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

/** 좁은 화면용 공정 목록 (간트 대신) */
export function TaskList({
  tasks,
  dates,
  selectedId,
  onSelect,
  progress,
}: {
  tasks: ScheduleTask[]
  dates: Record<Id, TaskDates>
  selectedId?: Id
  onSelect: (id: Id) => void
  progress: Record<Id, number>
}) {
  return (
    <ol className="flex flex-col gap-1.5">
      {tasks.map((t, i) => {
        const d = dates[t.id]
        const p = progress[t.id] ?? 0
        return (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onSelect(t.id)}
              aria-pressed={t.id === selectedId}
              className={cx('flex w-full items-center gap-3 rounded-xl bg-surface p-3 text-left shadow-card', t.id === selectedId && 'ring-2 ring-ink')}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white" style={{ background: TRADE_COLOR[t.trade] }}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{t.name}</span>
                <span className="block text-[12px] text-ink-3">
                  {md(d.start)}
                  {d.end !== d.start ? ` ~ ${md(d.end)}` : ''} · {t.days}일{t.cost > 0 ? ` · ${formatManwon(t.cost)}` : ''}
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
                  <span className="block h-full bg-leaf" style={{ width: `${p * 100}%` }} />
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
