import type { ReactNode } from 'react'
import { href } from '../../../lib/router.ts'
import { cx } from '../../ui.tsx'
import { sectionHref } from '../scroll.ts'

/** 문서 본문용 작은 타이포 조각들 */

export function DocSection({ id, no, title, children }: { id: string; no: number; title: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-h`} data-doc-section className="scroll-mt-20 border-t border-line pt-10 pb-4 outline-none first:border-t-0 first:pt-0">
      <p className="font-mono text-[11.5px] tracking-widest text-oak-ink">{String(no).padStart(2, '0')}</p>
      <h2 id={`${id}-h`} className="mt-1 mb-4 text-[24px] font-bold tracking-tight">
        {title}
      </h2>
      <div className="flex flex-col gap-4 text-[15px] leading-[1.75] text-ink-2">{children}</div>
    </section>
  )
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-3 text-[17px] font-bold tracking-tight text-ink">{children}</h3>
}

export function Ul({ children, ordered }: { children: ReactNode; ordered?: boolean }) {
  const cls = cx('flex flex-col gap-1.5 pl-5', ordered ? 'list-decimal marker:font-mono marker:text-[13px] marker:text-oak-ink' : 'list-disc marker:text-oak')
  return ordered ? <ol className={cls}>{children}</ol> : <ul className={cls}>{children}</ul>
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-6 items-center justify-center rounded-md bg-surface px-1.5 py-0.5 font-mono text-[12.5px] leading-5 font-semibold text-ink shadow-[inset_0_-1.5px_0_var(--color-line),inset_0_0_0_1px_var(--color-line)]">
      {children}
    </kbd>
  )
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-sunken px-1 py-0.5 font-mono text-[13px] text-ink">{children}</code>
}

export function Pre({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl bg-ink px-4 py-3.5 font-mono text-[13px] leading-relaxed text-paper">
      <code>{children}</code>
    </pre>
  )
}

type CalloutTone = 'note' | 'warn' | 'iot'

export function Callout({ tone = 'note', title, children }: { tone?: CalloutTone; title?: string; children: ReactNode }) {
  return (
    <aside
      className={cx(
        'rounded-xl border-l-4 px-4 py-3 text-[14.5px] leading-relaxed',
        tone === 'note' && 'border-oak bg-oak-soft/60 text-ink',
        tone === 'warn' && 'border-brick bg-brick-soft/70 text-ink',
        tone === 'iot' && 'border-volt bg-volt-soft/70 text-ink',
      )}
    >
      {title ? <p className="mb-1 font-semibold">{title}</p> : null}
      <div className="flex flex-col gap-2">{children}</div>
    </aside>
  )
}

export function Table({ head, rows }: { head: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-line">
      <table className="w-full min-w-[520px] border-collapse bg-surface text-left text-[14px]">
        <thead className="bg-sunken text-[12.5px] text-ink-2">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line-soft align-top">
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="px-3 py-2 font-semibold whitespace-nowrap text-ink">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="px-3 py-2 text-ink-2">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** 앱 화면으로 가는 링크 */
export function AppLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a href={href(to)} className="font-medium text-oak-ink underline decoration-oak/60 underline-offset-4 hover:decoration-oak">
      {children}
    </a>
  )
}

/** 문서 안 다른 절로 가는 링크 */
export function DocLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a href={sectionHref('/docs', to)} className="font-medium text-oak-ink underline decoration-oak/60 underline-offset-4 hover:decoration-oak">
      {children}
    </a>
  )
}

export function ExtLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a href={to} target="_blank" rel="noreferrer" className="font-medium text-oak-ink underline decoration-oak/60 underline-offset-4 hover:decoration-oak">
      {children}
      <span className="sr-only"> (새 탭)</span>
    </a>
  )
}
