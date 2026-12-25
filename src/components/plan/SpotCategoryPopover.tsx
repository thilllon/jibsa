import { useEffect, useRef } from 'react'
import type { ProductCategory } from '../../types.ts'
import { CATEGORY_GROUP_LABEL, CATEGORY_INFO, type CategoryGroup } from '../../lib/labels.ts'

const GROUPS: CategoryGroup[] = ['furniture', 'fixture', 'iot']

const BY_GROUP = GROUPS.map((g) => ({
  group: g,
  items: (Object.keys(CATEGORY_INFO) as ProductCategory[]).filter((c) => CATEGORY_INFO[c].group === g),
}))

/** 자리 도구: 방 안을 누른 자리에 뜨는 종류 고르기 */
export function SpotCategoryPopover({
  x,
  y,
  roomName,
  bounds,
  onPick,
  onClose,
}: {
  x: number
  y: number
  roomName: string
  bounds: { w: number; h: number }
  onPick: (c: ProductCategory) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const W = Math.min(300, bounds.w - 16)
  const H = Math.min(360, bounds.h - 16)
  const left = Math.max(8, Math.min(x + 10, bounds.w - W - 8))
  const top = Math.max(8, Math.min(y + 10, bounds.h - H - 8))

  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
    const onDown = (e: PointerEvent) => {
      // 평면도 위 누름은 PlanCanvas가 직접 닫거나 새 자리로 옮긴다. 여기서 또 닫으면 옮긴 팝오버가 사라진다
      if (e.target instanceof Element && e.target.closest('[data-plan-canvas]')) return
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    // 같은 클릭으로 바로 닫히지 않게 다음 틱에 건다
    const t = setTimeout(() => window.addEventListener('pointerdown', onDown), 0)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [onClose])

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="자리 종류 고르기"
      className="absolute z-20 flex flex-col overflow-hidden rounded-xl bg-surface shadow-pop"
      style={{ left, top, width: W, maxHeight: H }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="flex items-center justify-between border-b border-line-soft px-3 py-2">
        <span className="text-[13px] font-semibold">
          <span className="text-ink-3">{roomName} · </span>무엇이 들어가나요?
        </span>
        <button type="button" aria-label="닫기" onClick={onClose} className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-sunken">
          ✕
        </button>
      </div>
      <div className="overflow-y-auto p-2">
        {BY_GROUP.map(({ group, items }) => (
          <div key={group} className="mb-2 last:mb-0">
            <div className="px-1 pb-1 text-[11.5px] font-medium text-ink-3">{CATEGORY_GROUP_LABEL[group]}</div>
            <div className="grid grid-cols-3 gap-1">
              {items.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onPick(c)}
                  className="flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[12px] text-ink-2 hover:bg-sunken focus-visible:bg-sunken"
                >
                  <span aria-hidden className="text-[18px] leading-6">
                    {CATEGORY_INFO[c].emoji}
                  </span>
                  <span className="leading-tight">{CATEGORY_INFO[c].label}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
