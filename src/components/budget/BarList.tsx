import { formatManwon, formatWon } from '../../lib/util.ts'

export interface BarItem {
  key: string
  label: string
  value: number
  color: string
  /** 막대 위 작은 보조 문구 */
  sub?: string
  onClick?: () => void
}

/** 가로 막대 목록. 숫자는 텍스트로도 보여서 스크린리더가 그대로 읽는다 */
export function BarList({ items, total, emptyText = '아직 금액이 없어요' }: { items: BarItem[]; total?: number; emptyText?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  const sum = total ?? items.reduce((s, i) => s + i.value, 0)
  if (!items.length || sum <= 0) return <p className="py-6 text-center text-sm text-ink-3">{emptyText}</p>
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((i) => {
        const pct = sum > 0 ? Math.round((i.value / sum) * 100) : 0
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="min-w-0 truncate font-medium">
                {i.label}
                {i.sub ? <span className="ml-1.5 font-normal text-ink-3">{i.sub}</span> : null}
              </span>
              <span className="shrink-0 tabular-nums" title={formatWon(i.value)}>
                {formatManwon(i.value)} <span className="text-ink-3">· {pct}%</span>
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${(i.value / max) * 100}%`, background: i.color }} />
            </div>
          </>
        )
        return (
          <li key={i.key}>
            {i.onClick ? (
              <button type="button" onClick={i.onClick} className="block w-full rounded-md text-left hover:bg-sunken/60">
                {body}
              </button>
            ) : (
              body
            )}
          </li>
        )
      })}
    </ul>
  )
}
