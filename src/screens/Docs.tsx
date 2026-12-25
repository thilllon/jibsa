import { useEffect, useState, type ComponentType } from 'react'
import { PhotoSection, PlanSection, SpotSection, StartSection } from '../components/landing/docs/GuideSections.tsx'
import { HaSection, IotSection, SimSection } from '../components/landing/docs/IotSections.tsx'
import { AiSection, BudgetSection, ContributeSection, DataSection } from '../components/landing/docs/MoreSections.tsx'
import { onSectionClick, sectionHref, useInitialSection } from '../components/landing/scroll.ts'
import { SiteFooter, SiteHeader } from '../components/landing/SiteChrome.tsx'
import { cx } from '../components/ui.tsx'
import { href } from '../lib/router.ts'

const SECTIONS: { id: string; title: string; Body: ComponentType<{ no: number }> }[] = [
  { id: 'start', title: '시작하기', Body: StartSection },
  { id: 'photos', title: '사진 찍는 법', Body: PhotoSection },
  { id: 'plan', title: '평면도 편집', Body: PlanSection },
  { id: 'spots', title: '자리와 후보', Body: SpotSection },
  { id: 'iot', title: 'IoT 설계 가이드', Body: IotSection },
  { id: 'sim', title: '시뮬레이터', Body: SimSection },
  { id: 'ha', title: 'Home Assistant로 옮기기', Body: HaSection },
  { id: 'budget', title: '견적·공정표 읽는 법', Body: BudgetSection },
  { id: 'data', title: '데이터·백업', Body: DataSection },
  { id: 'ai', title: 'AI 분석과 비용', Body: AiSection },
  { id: 'contribute', title: '기여하기', Body: ContributeSection },
]

/** 지금 화면 위쪽에 걸린 절 id */
function useActiveSection(): string {
  const [active, setActive] = useState(SECTIONS[0].id)
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e)
    if (!('IntersectionObserver' in window) || !els.length) return
    const visible = new Map<string, number>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.set(e.target.id, e.boundingClientRect.top)
          else visible.delete(e.target.id)
        }
        // 보이는 절 가운데 가장 위에 있는 것
        let best: string | undefined
        let bestTop = Infinity
        for (const [id, top] of visible) if (top < bestTop) [best, bestTop] = [id, top]
        if (best) setActive(best)
      },
      { rootMargin: '-72px 0px -55% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  return active
}

function Toc({ active, onNavigate }: { active: string; onNavigate?: () => void }) {
  return (
    <ol className="flex flex-col gap-0.5 text-[13.5px]">
      {SECTIONS.map((s, i) => (
        <li key={s.id}>
          <a
            href={sectionHref('/docs', s.id)}
            onClick={(e) => {
              onSectionClick('/docs', s.id)(e)
              onNavigate?.()
            }}
            aria-current={active === s.id ? 'location' : undefined}
            className={cx(
              'flex items-baseline gap-2 rounded-md border-l-2 px-2.5 py-1.5 transition-colors',
              active === s.id ? 'border-oak bg-surface font-semibold text-ink' : 'border-transparent text-ink-2 hover:bg-sunken hover:text-ink',
            )}
          >
            <span className="font-mono text-[11px] text-ink-3">{String(i + 1).padStart(2, '0')}</span>
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  )
}

export default function Docs() {
  useInitialSection('/docs')
  const active = useActiveSection()
  const [tocOpen, setTocOpen] = useState(false)

  useEffect(() => {
    const prev = document.title
    document.title = '문서 · 집사 jibsa'
    return () => {
      document.title = prev
    }
  }, [])

  return (
    <div className="min-h-dvh break-keep bg-paper text-ink">
      <SiteHeader current="docs" />
      <div className="border-b border-line bg-grid">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[11.5px] tracking-widest text-oak-ink uppercase">Docs</p>
          <h1 className="mt-2 text-[32px] font-extrabold tracking-tight sm:text-[40px]">집사 사용 안내</h1>
          <p className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-ink-2">
            사진 찍는 법부터 IoT 설계, Home Assistant로 옮기기까지. 처음이라면 <a className="font-medium text-oak-ink underline underline-offset-4" href={href('/app')}>데모 집</a>을 옆에 열어 두고 읽으면 빨라요.
          </p>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12 lg:py-12">
        {/* 좁은 화면: 접히는 목차 */}
        <nav aria-label="문서 목차" className="lg:hidden">
          <button
            type="button"
            aria-expanded={tocOpen}
            aria-controls="docs-toc-mobile"
            onClick={() => setTocOpen((v) => !v)}
            className="flex h-11 w-full items-center justify-between rounded-lg bg-surface px-3.5 text-[14px] font-semibold shadow-card"
          >
            <span>
              목차 <span className="ml-1 font-normal text-ink-3">· {SECTIONS.find((s) => s.id === active)?.title}</span>
            </span>
            <span aria-hidden className={cx('font-mono transition-transform', tocOpen && 'rotate-45')}>
              +
            </span>
          </button>
          {tocOpen && (
            <div id="docs-toc-mobile" className="mt-2 rounded-lg bg-paper p-1">
              <Toc active={active} onNavigate={() => setTocOpen(false)} />
            </div>
          )}
        </nav>

        {/* 넓은 화면: 따라오는 목차 */}
        <nav aria-label="문서 목차" className="hidden lg:block">
          <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-6">
            <p className="mb-2 px-2.5 font-mono text-[11px] tracking-widest text-ink-3 uppercase">목차</p>
            <Toc active={active} />
          </div>
        </nav>

        <main id="main" tabIndex={-1} className="flex max-w-3xl min-w-0 flex-col gap-8 outline-none">
          {SECTIONS.map((s, i) => (
            <s.Body key={s.id} no={i + 1} />
          ))}
          <p className="border-t border-line pt-6 text-[13.5px] text-ink-3">
            문서가 틀렸거나 부족하면 GitHub 이슈로 알려 주세요. 문서도 코드와 같이 고칠 수 있어요.
          </p>
        </main>
      </div>
      <SiteFooter />
    </div>
  )
}
