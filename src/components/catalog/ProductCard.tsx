import type { Product } from '../../types.ts'
import { CATEGORY_INFO } from '../../lib/labels.ts'
import { Badge, cx } from '../ui.tsx'
import { ProductThumb } from '../ProductThumb.tsx'
import { formatUnitPrice } from './logic.ts'
import { IotBadges } from './IotBadges.tsx'

/** 카드 그리드의 제품 하나. 버튼 전체가 클릭 영역 */
export function ProductCard({
  product,
  onClick,
  selected,
  badge,
  ariaLabel,
}: {
  product: Product
  onClick: () => void
  selected?: boolean
  badge?: React.ReactNode
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={selected}
      className={cx(
        'group flex min-w-0 flex-col gap-2 rounded-xl bg-surface p-2 text-left shadow-card transition-shadow hover:shadow-pop',
        selected && 'ring-2 ring-volt',
      )}
    >
      <div className="relative">
        <ProductThumb product={product} />
        {badge ? <div className="absolute top-1.5 left-1.5">{badge}</div> : null}
        {product.source !== 'seed' ? (
          <div className="absolute bottom-1.5 left-1.5">
            <Badge tone={product.source === 'ai' ? 'volt' : 'oak'}>{product.source === 'ai' ? 'AI' : '내 제품'}</Badge>
          </div>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-[11.5px] text-ink-3">
          {CATEGORY_INFO[product.category]?.label}
          {product.brand ? ` · ${product.brand}` : ''}
        </span>
        <span className="line-clamp-2 text-[13.5px] leading-snug font-semibold">{product.name}</span>
        <span className="text-[13px] font-bold">{formatUnitPrice(product)}</span>
        <IotBadges iot={product.iot} compact />
      </div>
    </button>
  )
}
