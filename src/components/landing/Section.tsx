import type { ReactNode } from 'react'
import { cx } from '../ui.tsx'

/** 랜딩 한 구역. id는 ?s= 스크롤 대상이 되므로 tabIndex=-1로 포커스를 받을 수 있게 둔다. */
export function Section({ id, className, inner, children }: { id: string; className?: string; inner?: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={cx('scroll-mt-14 outline-none', className)}>
      <div className={cx('mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24', inner)}>{children}</div>
    </section>
  )
}

/** 섹션 머리: 도면 번호처럼 붙는 작은 표식 + 제목 */
export function SectionHead({ no, kicker, title, children, id, invert }: { no: string; kicker: string; title: ReactNode; children?: ReactNode; id: string; invert?: boolean }) {
  return (
    <div className="mb-10 grid gap-4 md:grid-cols-[180px_1fr] md:gap-8">
      <div className={cx('flex items-baseline gap-2 font-mono text-[11.5px] tracking-widest uppercase', invert ? 'text-oak' : 'text-oak-ink')}>
        <span className={cx('border-b-2 pb-0.5', invert ? 'border-oak' : 'border-oak-ink')}>{no}</span>
        <span>{kicker}</span>
      </div>
      <div>
        <h2 id={`${id}-title`} className="text-[28px] leading-[1.25] font-bold tracking-tight text-balance sm:text-[34px]">
          {title}
        </h2>
        {children ? <div className={cx('mt-3 max-w-2xl text-[15.5px] leading-relaxed text-pretty', invert ? 'text-paper/75' : 'text-ink-2')}>{children}</div> : null}
      </div>
    </div>
  )
}

