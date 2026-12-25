import { useEffect, useState, type ReactNode } from 'react'
import { Field, Input, cx } from '../ui.tsx'

/** 숫자 입력: 타이핑 중에는 글자 그대로 두고, 올바른 값만 반영. 포커스가 빠지면 범위로 맞춘다 */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = 'cm',
  hint,
  className,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  hint?: ReactNode
  className?: string
}) {
  const [draft, setDraft] = useState(String(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setDraft(String(Math.round(value * 10) / 10))
  }, [value, focused])

  const clampN = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))

  return (
    <Field label={label} hint={hint} className={className}>
      <div className="relative">
        <Input
          type="number"
          inputMode="decimal"
          value={draft}
          step={step}
          min={min}
          max={max}
          className="w-full pr-9"
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setDraft(e.target.value)
            const n = Number(e.target.value)
            if (e.target.value !== '' && Number.isFinite(n) && n === clampN(n)) onChange(n)
          }}
          onBlur={() => {
            setFocused(false)
            const n = Number(draft)
            const next = draft === '' || !Number.isFinite(n) ? value : clampN(n)
            if (next !== value) onChange(next)
            setDraft(String(next))
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[12px] text-ink-3">{unit}</span>
      </div>
    </Field>
  )
}

/** 사이드바 섹션 제목 */
export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-2 pt-1', className)}>
      <h3 className="text-[12.5px] font-semibold tracking-tight text-ink-3">{children}</h3>
      {action}
    </div>
  )
}

export function CloseButton({ onClick, label = '선택 해제' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} title={`${label} (Esc)`} onClick={onClick} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink">
      ✕
    </button>
  )
}
