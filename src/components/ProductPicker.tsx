import { useMemo, useState } from 'react'
import type { Id, ProductCategory } from '../types.ts'
import { CATEGORY_INFO } from '../lib/labels.ts'
import { useAllProducts, useStore } from '../store.ts'
import { Badge, Button, EmptyState } from './ui.tsx'
import { Modal } from './catalog/Modal.tsx'
import { ProductFilterBar } from './catalog/ProductFilterBar.tsx'
import { ProductCard } from './catalog/ProductCard.tsx'
import { ProductForm } from './catalog/ProductForm.tsx'
import { EMPTY_FILTER, emptyProductDraft, filterProducts, type ProductFilter } from './catalog/logic.ts'

/**
 * 카탈로그에서 제품을 고르는 모달. category를 주면 그 카테고리로 먼저 거른다.
 * "직접 추가"로 새 제품을 만들면 바로 onPick(새 id).
 * selectedIds: 이미 후보인 제품 표시용 (선택)
 */
export function ProductPicker({
  category,
  onPick,
  onClose,
  selectedIds,
}: {
  category?: ProductCategory
  onPick: (productId: Id) => void
  onClose: () => void
  selectedIds?: Id[]
}) {
  const products = useAllProducts()
  const addProduct = useStore((s) => s.addProduct)
  const [mode, setMode] = useState<'browse' | 'create'>('browse')
  const [filter, setFilter] = useState<ProductFilter>(() => ({
    ...EMPTY_FILTER,
    categories: category ? [category] : [],
    group: category ? CATEGORY_INFO[category].group : undefined,
  }))
  const list = useMemo(() => filterProducts(products, filter), [products, filter])
  const chosen = new Set(selectedIds ?? [])
  const limit = 120

  if (mode === 'create') {
    return (
      <Modal title="제품 직접 추가" onClose={onClose}>
        <ProductForm
          initial={{ ...emptyProductDraft(filter.categories[0] ?? category ?? 'decor'), name: filter.query.trim() }}
          submitLabel="추가하고 고르기"
          onCancel={() => setMode('browse')}
          onSave={(draft) => onPick(addProduct(draft))}
        />
      </Modal>
    )
  }

  return (
    <Modal
      size="lg"
      title={category ? `${CATEGORY_INFO[category].emoji} ${CATEGORY_INFO[category].label} 고르기` : '제품 고르기'}
      onClose={onClose}
      headerExtra={
        <Button size="sm" variant="secondary" onClick={() => setMode('create')}>
          + 직접 추가
        </Button>
      }
    >
      <div className="sticky top-0 z-10 border-b border-line-soft bg-paper/95 px-4 pt-3 pb-3 backdrop-blur">
        <ProductFilterBar filter={filter} onChange={setFilter} scope={products} />
      </div>
      <div className="p-4">
        <p className="mb-2 text-[12.5px] text-ink-3" aria-live="polite">
          {list.length}개
        </p>
        {list.length ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {list.slice(0, limit).map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onClick={() => onPick(p.id)}
                ariaLabel={`${p.name} 고르기`}
                badge={chosen.has(p.id) ? <Badge tone="ink">후보</Badge> : null}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="맞는 제품이 없어요"
            action={
              <Button variant="primary" onClick={() => setMode('create')}>
                직접 추가하기
              </Button>
            }
          >
            찾는 제품의 이름·가격·크기만 적어도 비교할 수 있어요.
          </EmptyState>
        )}
        {list.length > limit ? <p className="mt-3 text-center text-[12.5px] text-ink-3">검색어나 필터로 더 좁혀 보세요 ({list.length - limit}개 더)</p> : null}
      </div>
    </Modal>
  )
}
