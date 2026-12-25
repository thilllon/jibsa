import type { ProductCategory } from '../../types.ts'
import { CATEGORY_GROUP_LABEL, CATEGORY_INFO, type CategoryGroup } from '../../lib/labels.ts'
import { Select, cx } from '../ui.tsx'
import { GROUPS, categoriesOf } from './ProductFilterBar.tsx'

export type NavValue = { kind: 'all' } | { kind: 'group'; group: CategoryGroup } | { kind: 'category'; category: ProductCategory }

function encode(v: NavValue): string {
  return v.kind === 'all' ? 'all' : v.kind === 'group' ? `g:${v.group}` : `c:${v.category}`
}

function decode(s: string): NavValue {
  if (s.startsWith('g:')) return { kind: 'group', group: s.slice(2) as CategoryGroup }
  if (s.startsWith('c:')) return { kind: 'category', category: s.slice(2) as ProductCategory }
  return { kind: 'all' }
}

/** 카탈로그 왼쪽 분류 목록. 좁은 화면에서는 선택 상자 */
export function CategoryNav({
  value,
  onChange,
  counts,
  total,
}: {
  value: NavValue
  onChange: (v: NavValue) => void
  counts: Partial<Record<ProductCategory, number>>
  total: number
}) {
  const groupCount = (g: CategoryGroup) => categoriesOf(g).reduce((s, c) => s + (counts[c] ?? 0), 0)
  const cur = encode(value)

  const item = (v: NavValue, label: React.ReactNode, n: number, level: 0 | 1) => {
    const on = encode(v) === cur
    return (
      <button
        key={encode(v)}
        type="button"
        aria-current={on || undefined}
        onClick={() => onChange(v)}
        className={cx(
          'flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors',
          level === 0 ? 'font-semibold' : 'pl-3 text-ink-2',
          on ? 'bg-ink text-paper' : 'hover:bg-sunken',
          !n && !on && 'opacity-55',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className={cx('text-[11.5px]', on ? 'text-paper/70' : 'text-ink-3')}>{n}</span>
      </button>
    )
  }

  return (
    <>
      <Select aria-label="분류" className="w-full lg:hidden" value={cur} onChange={(e) => onChange(decode(e.target.value))}>
        <option value="all">전체 ({total})</option>
        {GROUPS.map((g) => (
          <optgroup key={g} label={CATEGORY_GROUP_LABEL[g]}>
            <option value={`g:${g}`}>
              {CATEGORY_GROUP_LABEL[g]} 전체 ({groupCount(g)})
            </option>
            {categoriesOf(g).map((c) => (
              <option key={c} value={`c:${c}`}>
                {CATEGORY_INFO[c].emoji} {CATEGORY_INFO[c].label} ({counts[c] ?? 0})
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
      <nav aria-label="제품 분류" className="hidden flex-col gap-3 lg:flex">
        {item({ kind: 'all' }, '전체', total, 0)}
        {GROUPS.map((g) => (
          <div key={g} className="flex flex-col gap-0.5">
            {item({ kind: 'group', group: g }, CATEGORY_GROUP_LABEL[g], groupCount(g), 0)}
            {categoriesOf(g).map((c) =>
              item(
                { kind: 'category', category: c },
                <>
                  <span aria-hidden>{CATEGORY_INFO[c].emoji}</span> {CATEGORY_INFO[c].label}
                </>,
                counts[c] ?? 0,
                1,
              ),
            )}
          </div>
        ))}
      </nav>
    </>
  )
}
