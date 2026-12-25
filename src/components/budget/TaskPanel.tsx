import type { Home, ScheduleTask } from '../../types.ts'
import { ROOM_KIND_LABEL, TRADE_LABEL } from '../../lib/labels.ts'
import { formatWon } from '../../lib/util.ts'
import { useStore } from '../../store.ts'
import type { TaskDates } from '../../engine/schedule.ts'
import { Badge, Button, Card } from '../ui.tsx'
import { TRADE_COLOR } from './theme.ts'

export function checkKey(taskId: string, item: string): string {
  return `${taskId}:${item}`
}

export function taskProgress(home: Home, t: ScheduleTask): number {
  if (!t.checklist.length) return 0
  const checks = home.scheduleChecks ?? {}
  return t.checklist.filter((c) => checks[checkKey(t.id, c)]).length / t.checklist.length
}

const fmtDate = (iso: string) => {
  const [, m, d] = iso.split('-')
  const wd = '일월화수목금토'[new Date(`${iso}T00:00:00Z`).getUTCDay()]
  return `${Number(m)}/${Number(d)}(${wd})`
}

/** 공정 상세: 날짜·비용·관련 방, 점검 항목 체크 */
export function TaskPanel({ home, task, dates, tasks, onClose }: { home: Home; task: ScheduleTask; dates: TaskDates; tasks: ScheduleTask[]; onClose?: () => void }) {
  const mutate = useStore((s) => s.mutate)
  const checks = home.scheduleChecks ?? {}
  const done = task.checklist.filter((c) => checks[checkKey(task.id, c)]).length
  const deps = task.dependsOn.map((id) => tasks.find((t) => t.id === id)?.name).filter(Boolean)
  const rooms = task.roomIds.map((id) => home.rooms.find((r) => r.id === id)).filter((r) => !!r)

  const toggle = (item: string, value: boolean) =>
    mutate((h) => {
      const map = (h.scheduleChecks ??= {})
      if (value) map[checkKey(task.id, item)] = true
      else delete map[checkKey(task.id, item)]
    })

  return (
    <Card className="print-break-avoid print-flat p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12px] text-ink-3">
            <i aria-hidden className="size-2.5 rounded-sm" style={{ background: TRADE_COLOR[task.trade] }} />
            {TRADE_LABEL[task.trade]}
          </div>
          <h2 className="mt-0.5 text-[17px] font-semibold">{task.name}</h2>
        </div>
        {onClose && (
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="공정 상세 닫기" className="no-print">
            ✕
          </Button>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
        <div>
          <dt className="text-[11.5px] text-ink-3">기간</dt>
          <dd className="font-medium">
            {fmtDate(dates.start)}
            {dates.end !== dates.start ? ` ~ ${fmtDate(dates.end)}` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-ink-3">작업일</dt>
          <dd className="font-medium">{task.days}일</dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-ink-3">비용</dt>
          <dd className="font-medium tabular-nums">{task.cost > 0 ? formatWon(task.cost) : <span className="text-ink-3">자재 미정</span>}</dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-ink-3">선행 공정</dt>
          <dd className="font-medium">{deps.length ? deps.join(', ') : '없음 (첫 공정)'}</dd>
        </div>
      </dl>

      {rooms.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {rooms.map((r) => (
            <Badge key={r.id}>{r.name || ROOM_KIND_LABEL[r.kind]}</Badge>
          ))}
          {task.spotIds.length > 0 && <Badge tone="oak">자리 {task.spotIds.length}곳</Badge>}
        </div>
      )}

      <div className="mt-4 flex items-baseline justify-between">
        <h3 className="text-[13px] font-semibold">점검 항목</h3>
        <span className="text-[12px] text-ink-3">
          {done}/{task.checklist.length}
        </span>
      </div>
      <ul className="mt-1.5 flex flex-col">
        {task.checklist.map((item) => {
          const on = !!checks[checkKey(task.id, item)]
          return (
            <li key={item}>
              <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1.5 text-[13px] hover:bg-sunken/60">
                <input type="checkbox" checked={on} onChange={(e) => toggle(item, e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--color-leaf)]" />
                <span className={on ? 'text-ink-3 line-through' : ''}>{item}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
