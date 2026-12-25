import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../ui.tsx'

export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * 모달 다이얼로그: 포커스 가두기, Esc 닫기, 닫으면 원래 포커스로 복귀.
 * Esc는 다이얼로그 요소에서만 받으므로 모달이 겹쳐도 맨 위 것만 닫힌다.
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  size = 'md',
  headerExtra,
  placement = 'center',
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  headerExtra?: ReactNode
  /** right: 오른쪽에서 나오는 서랍 */
  placement?: 'center' | 'right'
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = ref.current
    // 첫 입력칸(없으면 다이얼로그 자체)에 포커스
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>('input, select, textarea')
    ;(first ?? el)?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // 포털로 띄운 안쪽 모달의 키 이벤트도 React 트리를 따라 올라오므로 걸러낸다
    if (!ref.current?.contains(e.target as Node)) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !ref.current) return
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement)
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return createPortal(
    <div
      className={cx('fixed inset-0 z-50 flex bg-ink/40', placement === 'right' ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-4')}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={cx(
          'flex w-full flex-col overflow-hidden bg-paper shadow-pop outline-none',
          placement === 'right' ? 'h-dvh sm:max-w-[440px]' : 'max-h-[92dvh] rounded-t-2xl sm:rounded-2xl',
          placement === 'center' && size === 'sm' && 'sm:max-w-md',
          placement === 'center' && size === 'md' && 'sm:max-w-2xl',
          placement === 'center' && size === 'lg' && 'sm:max-w-5xl',
        )}
      >
        <div className="flex items-center gap-2 border-b border-line-soft px-4 py-3">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-[16px] font-bold">
            {title}
          </h2>
          {headerExtra}
          <CloseButton onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft bg-surface px-4 py-3">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

export function CloseButton({ onClick, label = '닫기', className }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink', className)}
    >
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
        <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  )
}
