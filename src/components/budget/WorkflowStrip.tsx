import { href } from '../../lib/router.ts'
import { cx } from '../ui.tsx'

export interface WorkflowStep {
  n: number
  label: string
  path: string
  /** 진행 상태 한 줄 */
  status: string
  done: boolean
}

/** 작업 흐름 띠: 1 사진 → 2 평면도 → 3 자리별 제품 → 4 IoT → 5 견적·공정 */
export function WorkflowStrip({ steps }: { steps: WorkflowStep[] }) {
  const current = steps.find((s) => !s.done)?.n
  return (
    <nav aria-label="작업 순서">
      <ol className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 md:grid-cols-5">
        {steps.map((s) => (
          <li key={s.n}>
            <a
              href={href(s.path)}
              aria-current={s.n === current ? 'step' : undefined}
              className={cx(
                'flex h-full items-start gap-2.5 rounded-xl p-3 transition-colors',
                s.n === current ? 'bg-ink text-paper' : 'bg-surface shadow-card hover:bg-sunken',
              )}
            >
              <span
                aria-hidden
                className={cx(
                  'flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
                  s.done ? 'bg-leaf text-white' : s.n === current ? 'bg-oak text-ink' : 'bg-sunken text-ink-2',
                )}
              >
                {s.done ? '✓' : s.n}
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold">{s.label}</span>
                <span className={cx('block text-[12px]', s.n === current ? 'text-paper/75' : 'text-ink-3')}>
                  {s.done ? '완료 · ' : ''}
                  {s.status}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
