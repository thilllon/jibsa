import { useMemo } from 'react'
import type { Product, ProductCategory } from '../../types.ts'
import { CATEGORY_GROUP_LABEL, CATEGORY_INFO, type CategoryGroup } from '../../lib/labels.ts'
import { cx, Input, Select } from '../ui.tsx'
import { countByCategory, topTags, type ProductFilter, type ProductSort } from './logic.ts'

export const SORT_LABEL: Record<ProductSort, string> = {
  default: '기본순',
  'price-asc': '가격 낮은순',
  'price-desc': '가격 높은순',
  name: '이름순',
}

export const GROUPS = Object.keys(CATEGORY_GROUP_LABEL) as CategoryGroup[]

export function categoriesOf(group: CategoryGroup): ProductCategory[] {
  return (Object.keys(CATEGORY_INFO) as ProductCategory[]).filter((c) => CATEGORY_INFO[c].group === group)
}

export function Chip({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: React.ReactNode; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium transition-colors',
        active ? 'bg-ink text-paper' : 'bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-sunken',
      )}
    >
      {children}
      {count != null ? <span className={cx('text-[11px]', active ? 'text-paper/70' : 'text-ink-3')}>{count}</span> : null}
    </button>
  )
}

/** 만원 단위 입력 → 원 */
function parseManwon(s: string): number | undefined {
  const n = Number(s.replace(/[,\s]/g, ''))
  return s.trim() === '' || !Number.isFinite(n) || n < 0 ? undefined : n * 10_000
}

/**
 * 검색·카테고리·가격·정렬·태그 필터 줄. 제품 고르기 모달과 카탈로그 화면이 같이 쓴다.
 * scope: 태그·개수 계산에 쓸 제품 목록(보통 전체 카탈로그).
 */
export function ProductFilterBar({
  filter,
  onChange,
  scope,
  showCategories = true,
  searchId,
}: {
  filter: ProductFilter
  onChange: (f: ProductFilter) => void
  scope: Product[]
  showCategories?: boolean
  searchId?: string
}) {
  const counts = useMemo(() => countByCategory(scope), [scope])
  const tagScope = useMemo(
    () => scope.filter((p) => (filter.categories.length ? filter.categories.includes(p.category) : !filter.group || CATEGORY_INFO[p.category]?.group === filter.group)),
    [scope, filter.categories, filter.group],
  )
  const tags = useMemo(() => {
    const t = topTags(tagScope, 14)
    // 선택한 태그는 목록에서 빠져도 계속 보이게
    return [...new Set([...filter.tags, ...t])]
  }, [tagScope, filter.tags])

  const set = (patch: Partial<ProductFilter>) => onChange({ ...filter, ...patch })

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Input
            id={searchId}
            data-autofocus
            type="search"
            aria-label="제품 검색"
            placeholder="이름·브랜드·태그 검색 (초성 가능: ㅅㅍ)"
            value={filter.query}
            onChange={(e) => set({ query: e.target.value })}
            className="w-full"
          />
        </div>
        <div className="flex items-center gap-1">
          <Input
            aria-label="최소 가격(만원)"
            placeholder="최소"
            inputMode="numeric"
            className="w-[4.5rem]"
            defaultValue={filter.minPrice != null ? String(filter.minPrice / 10_000) : ''}
            onChange={(e) => set({ minPrice: parseManwon(e.target.value) })}
          />
          <span className="text-ink-3">~</span>
          <Input
            aria-label="최대 가격(만원)"
            placeholder="최대"
            inputMode="numeric"
            className="w-[4.5rem]"
            defaultValue={filter.maxPrice != null ? String(filter.maxPrice / 10_000) : ''}
            onChange={(e) => set({ maxPrice: parseManwon(e.target.value) })}
          />
          <span className="text-[12px] text-ink-3">만원</span>
        </div>
        <Select aria-label="정렬" value={filter.sort} onChange={(e) => set({ sort: e.target.value as ProductSort })}>
          {(Object.keys(SORT_LABEL) as ProductSort[]).map((s) => (
            <option key={s} value={s}>
              {SORT_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>

      {showCategories ? (
        <>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="분류">
            <Chip active={!filter.group && !filter.categories.length} onClick={() => set({ group: undefined, categories: [] })}>
              전체
            </Chip>
            {GROUPS.map((g) => (
              <Chip key={g} active={filter.group === g} onClick={() => set({ group: filter.group === g ? undefined : g, categories: [] })}>
                {CATEGORY_GROUP_LABEL[g]}
              </Chip>
            ))}
          </div>
          {filter.group || filter.categories.length ? (
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="카테고리">
              {categoriesOf(filter.group ?? CATEGORY_INFO[filter.categories[0]].group).map((c) => {
                const on = filter.categories.includes(c)
                return (
                  <Chip
                    key={c}
                    active={on}
                    count={counts[c] ?? 0}
                    onClick={() => set({ categories: on ? filter.categories.filter((x) => x !== c) : [...filter.categories, c] })}
                  >
                    <span aria-hidden>{CATEGORY_INFO[c].emoji}</span>
                    {CATEGORY_INFO[c].label}
                  </Chip>
                )
              })}
            </div>
          ) : null}
        </>
      ) : null}

      {tags.length ? (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="태그">
          {tags.map((t) => {
            const on = filter.tags.includes(t)
            return (
              <Chip key={t} active={on} onClick={() => set({ tags: on ? filter.tags.filter((x) => x !== t) : [...filter.tags, t] })}>
                #{t}
              </Chip>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
