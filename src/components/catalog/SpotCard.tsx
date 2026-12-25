import type { Product, Spot } from '../../types.ts'
import { CATEGORY_INFO, SPOT_STATUS_LABEL } from '../../lib/labels.ts'
import { formatWon } from '../../lib/util.ts'
import { Badge, cx } from '../ui.tsx'
import { ProductThumb } from '../ProductThumb.tsx'
import { formatPriceRange } from './logic.ts'
import { useStore } from '../../store.ts'
import { spotProductCost } from '../../engine/bom.ts'

export const STATUS_TONE: Record<Spot['status'], 'neutral' | 'oak' | 'leaf' | 'volt' | 'ink'> = {
  idea: 'neutral',
  deciding: 'oak',
  decided: 'leaf',
  ordered: 'volt',
  installed: 'ink',
}

export function StatusBadge({ status }: { status: Spot['status'] }) {
  return <Badge tone={STATUS_TONE[status]}>{SPOT_STATUS_LABEL[status]}</Badge>
}

/** 자리 보드의 카드 하나 */
export function SpotCard({
  spot,
  chosen,
  candidates,
  roomName,
  active,
  checked,
  onOpen,
  onToggleCheck,
  draggable,
  compact,
}: {
  spot: Spot
  chosen: Product | undefined
  candidates: Product[]
  roomName?: string
  active: boolean
  checked: boolean
  onOpen: () => void
  onToggleCheck: () => void
  draggable?: boolean
  compact?: boolean
}) {
  const info = CATEGORY_INFO[spot.category]
  const home = useStore((s) => s.home)
  const price = chosen ? formatWon(spotProductCost(home, chosen, spot).cost) : formatPriceRange(candidates.map((p) => spotProductCost(home, p, spot).cost))

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-jibsa-spot', spot.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      className={cx(
        'group relative flex flex-col rounded-xl bg-surface shadow-card transition-shadow hover:shadow-pop',
        active && 'ring-2 ring-volt',
        checked && 'ring-2 ring-oak',
        draggable && 'cursor-grab active:cursor-grabbing',
      )}
    >
      <label
        className={cx(
          'absolute top-1.5 left-1.5 z-[1] flex size-7 items-center justify-center rounded-md bg-surface/90 shadow-card transition-opacity',
          checked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100',
        )}
      >
        <input type="checkbox" className="size-4 accent-[var(--color-oak)]" checked={checked} onChange={onToggleCheck} aria-label={`${spot.name} 선택`} />
      </label>
      <button type="button" onClick={onOpen} className="flex flex-col gap-2 rounded-xl p-2 text-left" aria-label={`${spot.name} 자리 열기`} aria-current={active || undefined}>
        {compact ? null : chosen ? (
          <ProductThumb product={chosen} />
        ) : (
          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line bg-paper text-ink-3">
            <span className="text-[30px] opacity-70" aria-hidden>
              {info?.emoji ?? '📦'}
            </span>
            <span className="text-[12px]">{candidates.length ? `후보 ${candidates.length}개` : '후보 없음'}</span>
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-1 px-0.5">
          <div className="flex items-start gap-1.5">
            {compact ? (
              <span aria-hidden className="text-[15px] leading-5">
                {info?.emoji}
              </span>
            ) : null}
            <span className="line-clamp-2 flex-1 text-[13.5px] leading-snug font-semibold">{spot.name || info?.label}</span>
          </div>
          <span className="truncate text-[11.5px] text-ink-3">
            {[roomName, chosen ? chosen.name : info?.label].filter(Boolean).join(' · ')}
          </span>
          <div className="flex items-center justify-between gap-1.5">
            <span className={cx('truncate text-[13px] font-bold', !chosen && 'font-medium text-ink-3')}>{price || '—'}</span>
            <StatusBadge status={spot.status} />
          </div>
        </div>
      </button>
    </div>
  )
}
