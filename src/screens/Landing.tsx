import { useEffect } from 'react'
import '../components/landing/landing.css'
import { Faq } from '../components/landing/Faq.tsx'
import { Features } from '../components/landing/Features.tsx'
import { Hero } from '../components/landing/Hero.tsx'
import { HowItWorks } from '../components/landing/HowItWorks.tsx'
import { OpenSource } from '../components/landing/OpenSource.tsx'
import { Privacy } from '../components/landing/Privacy.tsx'
import { useInitialSection } from '../components/landing/scroll.ts'
import { SiteFooter, SiteHeader } from '../components/landing/SiteChrome.tsx'
import { href } from '../lib/router.ts'

/** 공개 첫 화면 (#/). 앱 셸 밖에서 단독으로 그려진다. */
export default function Landing() {
  useInitialSection('/')
  useEffect(() => {
    const prev = document.title
    document.title = '집사 jibsa · 사진으로 설계하는 우리집 인테리어 & IoT'
    return () => {
      document.title = prev
    }
  }, [])

  return (
    <div className="min-h-dvh break-keep bg-paper text-ink">
      <SiteHeader current="landing" />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <HowItWorks />
        <Features />
        <Privacy />
        <OpenSource />
        <Faq />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  )
}

function ClosingCta() {
  return (
    <section aria-labelledby="closing-title" className="bg-grid border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 id="closing-title" className="text-[26px] font-bold tracking-tight sm:text-[30px]">
            먼저 데모 집을 둘러보세요
          </h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-2">84㎡ 판상형 아파트 예시가 들어 있어요. 마음대로 바꿔 보고, 준비되면 설정에서 빈 집으로 새로 시작하면 됩니다.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a href={href('/app')} className="inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-4.5 text-[15px] font-semibold text-paper shadow-pop hover:bg-ink-2">
            데모 집 열어보기<span aria-hidden>→</span>
          </a>
          <a href={href('/docs')} className="inline-flex h-11 items-center rounded-lg bg-surface px-4.5 text-[15px] font-semibold shadow-[inset_0_0_0_1.5px_var(--color-ink)] hover:bg-oak-soft">
            문서 읽기
          </a>
        </div>
      </div>
    </section>
  )
}
