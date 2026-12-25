import type { Id, Product, Spot } from '../../types.ts'
import { TRANSPORT_LABEL } from '../../lib/labels.ts'
import { Badge, Button, cx } from '../ui.tsx'
import { ProductThumb } from '../ProductThumb.tsx'
import { IotBadges, POWER_LABEL } from './IotBadges.tsx'
import { formatDims, formatUnitPrice, safeHttpUrl } from './logic.ts'
import { useStore } from '../../store.ts'
import { spotProductCost } from '../../engine/bom.ts'
import { formatWon } from '../../lib/util.ts'

export interface CandidateActions {
  onChoose: (id: Id) => void
  onUnchoose: () => void
  onRemove: (id: Id) => void
  onOpen?: (id: Id) => void
}

function PriceLine({ product, spot }: { product: Product; spot: Spot }) {
  const home = useStore((s) => s.home)
  const unit = product.priceUnit ?? 'each'
  if (unit === 'each' && spot.quantity === 1) return <span className="text-[14px] font-bold">{formatWon(product.price)}</span>
  const c = spotProductCost(home, product, spot)
  return (
    <span className="flex flex-col">
      <span className="text-[14px] font-bold">{formatWon(c.cost)}</span>
      <span className="text-[11.5px] text-ink-3">
        {formatUnitPrice(product)} × {c.qty}
        {c.unit}
      </span>
    </span>
  )
}

function ExtLink({ url: raw }: { url?: string }) {
  const url = safeHttpUrl(raw)
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer noopener" className="text-[12px] font-medium text-blueprint underline underline-offset-2 hover:text-ink">
      판매처 ↗
    </a>
  )
}

/** 후보 카드를 나란히. 좁은 폭에서는 가로 스크롤 */
export function CandidateCards({ spot, products, actions }: { spot: Spot; products: Product[]; actions: CandidateActions }) {
  return (
    <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2" aria-label="후보 제품">
      {products.map((p) => {
        const chosen = p.id === spot.chosenProductId
        return (
          <li
            key={p.id}
            className={cx('flex w-[200px] shrink-0 snap-start flex-col gap-2 rounded-xl bg-surface p-2 shadow-card', chosen && 'ring-2 ring-leaf')}
          >
            <div className="relative">
              <ProductThumb product={p} />
              {chosen ? (
                <span className="absolute top-1.5 left-1.5">
                  <Badge tone="leaf">✓ 결정</Badge>
                </span>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1 px-0.5">
              {p.brand ? <span className="truncate text-[11.5px] text-ink-3">{p.brand}</span> : null}
              {actions.onOpen ? (
                <button type="button" className="line-clamp-2 text-left text-[13px] leading-snug font-semibold hover:underline" onClick={() => actions.onOpen?.(p.id)}>
                  {p.name}
                </button>
              ) : (
                <span className="line-clamp-2 text-[13px] leading-snug font-semibold">{p.name}</span>
              )}
              <PriceLine product={p} spot={spot} />
              <span className="text-[11.5px] text-ink-3">
                {formatDims(p.dims)}
                {p.material ? ` · ${p.material}` : ''}
              </span>
              {p.tags.length ? <span className="truncate text-[11.5px] text-ink-3">{p.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}</span> : null}
              <IotBadges iot={p.iot} compact />
              <div className="mt-auto flex items-center justify-between gap-1 pt-1">
                <ExtLink url={p.url} />
                <button
                  type="button"
                  onClick={() => actions.onRemove(p.id)}
                  className="ml-auto rounded-md px-1.5 py-1 text-[12px] text-ink-3 hover:bg-sunken hover:text-brick"
                  aria-label={`${p.name} 후보에서 빼기`}
                >
                  빼기
                </button>
              </div>
            </div>
            {chosen ? (
              <Button size="sm" variant="ghost" onClick={actions.onUnchoose}>
                결정 취소
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => actions.onChoose(p.id)}>
                이걸로 결정
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** 비교표: 행 = 항목, 열 = 후보 */
export function CandidateTable({ spot, products, actions }: { spot: Spot; products: Product[]; actions: CandidateActions }) {
  const home = useStore((s) => s.home)
  const costs = products.map((p) => spotProductCost(home, p, spot).cost)
  const min = Math.min(...costs)
  const rows: { label: string; cell: (p: Product, i: number) => React.ReactNode }[] = [
    {
      label: '가격',
      cell: (p, i) => (
        <span className={cx('font-bold', costs[i] === min && products.length > 1 && 'text-leaf')}>
          {formatWon(costs[i])}
          {(p.priceUnit ?? 'each') !== 'each' ? <span className="block text-[11px] font-normal text-ink-3">{formatUnitPrice(p)}</span> : null}
        </span>
      ),
    },
    { label: '크기', cell: (p) => formatDims(p.dims) },
    { label: '소재', cell: (p) => p.material || '—' },
    { label: '프로토콜', cell: (p) => (p.iot ? [p.iot.matter ? 'Matter' : '', ...p.iot.transports.map((t) => TRANSPORT_LABEL[t])].filter(Boolean).join(', ') : '—') },
    { label: '전원', cell: (p) => (p.iot ? POWER_LABEL[p.iot.power] + (p.iot.needsNeutral ? ' (중성선)' : '') : '—') },
    { label: '로컬제어', cell: (p) => (p.iot ? (p.iot.localControl ? '가능' : '클라우드') : '—') },
  ]

  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-max min-w-full border-separate border-spacing-0 text-[12.5px]">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-[1] bg-paper p-1.5 text-left font-medium text-ink-3">
              <span className="sr-only">항목</span>
            </th>
            {products.map((p) => (
              <th key={p.id} scope="col" className="w-36 max-w-36 p-1.5 text-left align-bottom font-semibold">
                <div className="flex items-center gap-1.5">
                  <ProductThumb product={p} size="sm" />
                  <span className="line-clamp-2 leading-snug">{p.name}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="sticky left-0 z-[1] border-t border-line-soft bg-paper p-1.5 text-left font-medium whitespace-nowrap text-ink-3">
                {r.label}
              </th>
              {products.map((p, i) => (
                <td key={p.id} className={cx('border-t border-line-soft p-1.5 align-top', p.id === spot.chosenProductId && 'bg-leaf-soft/50')}>
                  {r.cell(p, i)}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className="sticky left-0 z-[1] bg-paper p-1.5">
              <span className="sr-only">결정</span>
            </th>
            {products.map((p) => (
              <td key={p.id} className="p-1.5">
                {p.id === spot.chosenProductId ? (
                  <Badge tone="leaf">✓ 결정</Badge>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => actions.onChoose(p.id)} aria-label={`${p.name}(으)로 결정`}>
                    결정
                  </Button>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
