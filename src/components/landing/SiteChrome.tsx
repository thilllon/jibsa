import { href } from '../../lib/router.ts'
import { cx } from '../ui.tsx'
import { APP_VERSION, GITHUB_URL, blobUrl, onSectionClick, sectionHref } from './scroll.ts'

/** 랜딩·문서 공용 머리말과 꼬리말. 앱 셸(사이드바) 밖에서 쓰인다. */

export function Logo({ className }: { className?: string }) {
  return (
    <a href={href('/')} className={cx('flex items-center gap-2 rounded-md', className)} aria-label="집사 홈">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" width={28} height={28} />
      <span className="text-[17px] font-bold tracking-tight">집사</span>
      <span className="font-mono text-[11px] text-ink-3">jibsa</span>
    </a>
  )
}

export function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cx('size-4', className)} fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}

const LANDING_LINKS = [
  { id: 'how', label: '동작 방식' },
  { id: 'features', label: '기능' },
  { id: 'privacy', label: '프라이버시' },
  { id: 'faq', label: 'FAQ' },
]

export function SiteHeader({ current }: { current: 'landing' | 'docs' }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/90 backdrop-blur">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
      >
        본문으로 건너뛰기
      </a>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Logo />
        <nav aria-label="사이트" className="ml-auto flex items-center gap-0.5 text-[13.5px] font-medium text-ink-2">
          {current === 'landing' &&
            LANDING_LINKS.map((l) => (
              <a
                key={l.id}
                href={sectionHref('/', l.id)}
                onClick={onSectionClick('/', l.id)}
                className="hidden rounded-md px-2.5 py-1.5 hover:bg-sunken md:block"
              >
                {l.label}
              </a>
            ))}
          <a
            href={href('/docs')}
            aria-current={current === 'docs' ? 'page' : undefined}
            className={cx('rounded-md px-2.5 py-1.5 hover:bg-sunken', current === 'docs' && 'text-ink underline decoration-oak decoration-2 underline-offset-4')}
          >
            문서
          </a>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-sunken"
            aria-label="GitHub 저장소 (새 탭)"
          >
            <GithubIcon />
            <span className="hidden sm:inline">GitHub</span>
          </a>
          <a href={href('/app')} className="ml-1 inline-flex h-9 items-center rounded-lg bg-ink px-3 text-[13.5px] font-medium text-paper hover:bg-ink-2">
            앱 열기
          </a>
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-10 text-[13px] text-ink-3 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 flex flex-col gap-3 md:col-span-1">
          <Logo />
          <p className="max-w-xs leading-relaxed">사진으로 읽고, 구석구석 고르고, 집을 똑똑하게. 로컬 우선 오픈소스 인테리어·IoT 플래너.</p>
        </div>
        <FooterCol
          title="제품"
          links={[
            { label: '데모 집 열기', to: href('/app') },
            { label: '사진으로 시작', to: href('/app/photos') },
            { label: '평면도', to: href('/app/plan') },
            { label: 'IoT 설계', to: href('/app/iot') },
          ]}
        />
        <FooterCol
          title="문서"
          links={[
            { label: '시작하기', to: sectionHref('/docs', 'start') },
            { label: '사진 찍는 법', to: sectionHref('/docs', 'photos') },
            { label: 'IoT 설계 가이드', to: sectionHref('/docs', 'iot') },
            { label: '데이터·백업', to: sectionHref('/docs', 'data') },
          ]}
        />
        <FooterCol
          title="오픈소스"
          links={[
            { label: 'GitHub', to: GITHUB_URL, external: true },
            { label: '기여하기', to: sectionHref('/docs', 'contribute') },
            { label: 'MIT 라이선스', to: blobUrl('LICENSE'), external: true },
          ]}
        />
      </div>
      <div className="border-t border-line-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 font-mono text-[11.5px] text-ink-3 sm:px-6">
          <span>© 2026 jibsa contributors · MIT · {APP_VERSION} 실험 단계</span>
          <span>데이터는 이 브라우저에만 저장됩니다</span>
        </div>
        <p className="mx-auto max-w-6xl px-4 pb-5 text-[12px] leading-relaxed text-ink-3 sm:px-6">
          견적·공정·IoT 점검 결과는 참고용 추정치이고, 실제 시공 결과나 안전을 보증하지 않아요. 전기 배선 공사는 자격을 갖춘 전기공사업 등록 업체에 맡겨 주세요.
        </p>
      </div>
    </footer>
  )
}

function FooterCol({ title, links }: { title: string; links: { label: string; to: string; external?: boolean }[] }) {
  return (
    <div>
      <h2 className="mb-2 font-mono text-[11px] font-semibold tracking-widest text-ink-2 uppercase">{title}</h2>
      <ul className="flex flex-col gap-1.5">
        {links.map((l) => (
          <li key={l.label}>
            <a href={l.to} className="hover:text-ink hover:underline" {...(l.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
