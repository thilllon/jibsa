import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

/** 공용 UI 조각. 모든 화면이 같이 쓰므로 바꿀 때는 전체 화면을 확인할 것. */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'volt'
type ButtonSize = 'sm' | 'md'

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-45',
        size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-10 px-3.5 text-sm',
        variant === 'primary' && 'bg-ink text-paper hover:bg-ink-2',
        variant === 'secondary' && 'bg-surface text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-sunken',
        variant === 'ghost' && 'text-ink-2 hover:bg-sunken',
        variant === 'danger' && 'bg-surface text-brick shadow-[inset_0_0_0_1px_var(--color-brick-soft)] hover:bg-brick-soft',
        variant === 'volt' && 'bg-volt text-white hover:bg-volt-ink',
        className,
      )}
    />
  )
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx('rounded-xl bg-surface shadow-card', className)}>
      {children}
    </div>
  )
}

type Tone = 'neutral' | 'oak' | 'volt' | 'brick' | 'leaf' | 'ink'

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium leading-4',
        tone === 'neutral' && 'bg-sunken text-ink-2',
        tone === 'oak' && 'bg-oak-soft text-oak-ink',
        tone === 'volt' && 'bg-volt-soft text-volt-ink',
        tone === 'brick' && 'bg-brick-soft text-brick',
        tone === 'leaf' && 'bg-leaf-soft text-leaf',
        tone === 'ink' && 'bg-ink text-paper',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1', className)}>
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      {children}
      {hint ? <span className="text-[12px] text-ink-3">{hint}</span> : null}
    </label>
  )
}

const control =
  'h-9 rounded-lg bg-surface px-2.5 text-sm text-ink shadow-[inset_0_0_0_1px_var(--color-line)] outline-none focus:shadow-[inset_0_0_0_2px_var(--color-volt)] placeholder:text-ink-3'

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(control, className)} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cx(control, 'pr-7', className)}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(control, 'h-auto min-h-20 py-2 leading-relaxed', className)} />
}

/** 화면 제목줄 */
export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-4">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight">{title}</h1>
        {sub ? <p className="mt-0.5 text-sm text-ink-3">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children ? <div className="max-w-md text-sm text-ink-3">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

/** 가로 탭 (세그먼트) */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div role="tablist" className={cx('inline-flex rounded-lg bg-sunken p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-8 rounded-md px-3 text-[13px] font-medium transition-colors',
            o.value === value ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 숫자 통계 타일 */
export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'brick' | 'leaf' | 'volt' }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[12px] font-medium text-ink-3">{label}</span>
      <span className={cx('text-xl font-bold tracking-tight', tone === 'brick' && 'text-brick', tone === 'leaf' && 'text-leaf', tone === 'volt' && 'text-volt-ink')}>
        {value}
      </span>
      {sub ? <span className="text-[12px] text-ink-3">{sub}</span> : null}
    </div>
  )
}
