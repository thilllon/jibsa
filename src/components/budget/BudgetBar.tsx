import { formatManwon, formatWon } from '../../lib/util.ts'
import { cx } from '../ui.tsx'

/**
 * 예산 막대: 확정 금액(진한 색) + 미정 어림(빗금) vs 예산.
 * 예산을 넘으면 넘친 부분이 벽돌색으로 보인다.
 */
export function BudgetBar({ decided, pending, budget, className }: { decided: number; pending: number; budget: number; className?: string }) {
  const total = decided + pending
  const max = Math.max(total, budget, 1)
  const over = budget > 0 && total > budget
  const label = budget > 0 ? `예산 ${formatWon(budget)} 중 확정 ${formatWon(decided)}, 미정 어림 ${formatWon(pending)}` : `확정 ${formatWon(decided)}, 미정 어림 ${formatWon(pending)}`
  return (
    <div className={className}>
      <div role="img" aria-label={label} className="relative h-3 overflow-hidden rounded-full bg-sunken">
        <div className={cx('absolute inset-y-0 left-0', over ? 'bg-brick' : 'bg-ink')} style={{ width: `${(decided / max) * 100}%` }} />
        <div
          className="absolute inset-y-0"
          style={{
            left: `${(decided / max) * 100}%`,
            width: `${(pending / max) * 100}%`,
            background: `repeating-linear-gradient(135deg, var(--color-oak) 0 4px, var(--color-oak-soft) 4px 8px)`,
          }}
        />
        {budget > 0 && budget < max && <div className="absolute inset-y-0 w-0.5 bg-brick" style={{ left: `${(budget / max) * 100}%` }} />}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-ink-3">
        <span className="inline-flex items-center gap-1">
          <i aria-hidden className={cx('inline-block size-2 rounded-full', over ? 'bg-brick' : 'bg-ink')} /> 확정 {formatManwon(decided)}
        </span>
        {pending > 0 && (
          <span className="inline-flex items-center gap-1">
            <i aria-hidden className="inline-block size-2 rounded-full bg-oak" /> 미정 어림 {formatManwon(pending)}
          </span>
        )}
        {budget > 0 && <span>예산 {formatManwon(budget)}</span>}
      </div>
    </div>
  )
}
