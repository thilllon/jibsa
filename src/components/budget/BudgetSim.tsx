import { useId, useState } from 'react'
import { undecidedAt, type UndecidedSpot } from '../../engine/bom.ts'
import { formatManwon, formatWon } from '../../lib/util.ts'
import { Card, cx } from '../ui.tsx'

/**
 * 예산 시뮬레이션: 아직 안 고른 자리를 후보 중 가장 싼 것 ~ 가장 비싼 것 사이 어디로 고를지에 따라
 * 총액이 어떻게 달라지는지 본다.
 */
export function BudgetSim({ decided, undecided, budget }: { decided: number; undecided: UndecidedSpot[]; budget: number }) {
  const [t, setT] = useState(0.5)
  const id = useId()
  const withCandidates = undecided.filter((u) => u.candidateCount > 0)
  const lo = decided + undecidedAt(withCandidates, 0)
  const hi = decided + undecidedAt(withCandidates, 1)
  const at = decided + undecidedAt(withCandidates, t)
  const over = budget > 0 && at > budget
  const noCandidate = undecided.length - withCandidates.length

  // 0~max 축 위에 최저~최고 범위, 현재값, 예산선
  const axisMax = Math.max(hi, budget, 1) * 1.05
  const pos = (v: number) => `${(v / axisMax) * 100}%`

  const stepLabel = t <= 0.05 ? '가장 싼 후보로' : t >= 0.95 ? '가장 비싼 후보로' : Math.abs(t - 0.5) < 0.05 ? '중간 가격 후보로' : t < 0.5 ? '싼 쪽으로' : '비싼 쪽으로'

  return (
    <Card className="print-break-avoid p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">예산 시뮬레이션</h2>
        <span className="text-[12px] text-ink-3">미정 자리 {undecided.length}곳 기준</span>
      </div>
      {withCandidates.length === 0 ? (
        <p className="mt-3 text-sm text-ink-3">
          {undecided.length ? '후보 제품을 담아 둔 미정 자리가 없어요. 자리마다 후보를 2개 이상 담으면 가격 범위를 볼 수 있어요.' : '모든 자리를 골랐어요. 지금 합계가 최종 금액이에요.'}
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-[12px] text-ink-3">{stepLabel} 고르면</div>
              <div className={cx('text-2xl font-bold tracking-tight tabular-nums', over ? 'text-brick' : 'text-ink')} aria-live="polite">
                {formatManwon(at)}
              </div>
            </div>
            <div className="text-right text-[12.5px] text-ink-3">
              범위 {formatManwon(lo)} ~ {formatManwon(hi)}
              {budget > 0 ? (
                <div className={over ? 'text-brick' : 'text-leaf'}>{over ? `예산보다 ${formatManwon(at - budget)} 많아요` : `예산 안, ${formatManwon(budget - at)} 남아요`}</div>
              ) : null}
            </div>
          </div>

          <div className="relative mt-4 h-3 rounded-full bg-sunken" aria-hidden>
            <div className="absolute inset-y-0 rounded-full bg-oak-soft" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
            <div className="absolute inset-y-0 left-0 rounded-l-full bg-ink/15" style={{ width: pos(decided) }} />
            {budget > 0 && <div className="absolute -inset-y-1 w-0.5 bg-brick" style={{ left: pos(budget) }} title={`예산 ${formatWon(budget)}`} />}
            <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-ink shadow-card" style={{ left: pos(at) }} />
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-ink-3" aria-hidden>
            <span>0</span>
            {budget > 0 && <span className="text-brick">빨간 선 = 예산 {formatManwon(budget)}</span>}
            <span>{formatManwon(axisMax)}</span>
          </div>

          <label htmlFor={id} className="mt-4 block text-[12.5px] font-medium text-ink-2">
            미정 자리를 어느 가격대로 고를까요?
          </label>
          <input
            id={id}
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(t * 100)}
            onChange={(e) => setT(Number(e.target.value) / 100)}
            aria-valuetext={`${stepLabel} 고르면 총 ${formatManwon(at)}`}
            className="no-print mt-1 w-full accent-[var(--color-ink)]"
          />
          <div className="flex justify-between text-[11.5px] text-ink-3" aria-hidden>
            <span>최저가</span>
            <span>중간</span>
            <span>최고가</span>
          </div>
          {noCandidate > 0 && <p className="mt-2 text-[12px] text-ink-3">후보가 없는 자리 {noCandidate}곳은 계산에서 빠졌어요.</p>}
        </>
      )}
    </Card>
  )
}
