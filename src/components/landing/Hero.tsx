import type { ReactNode } from 'react'
import { href } from '../../lib/router.ts'
import { cx } from '../ui.tsx'
import { HeroPlan } from './HeroPlan.tsx'
import { GithubIcon } from './SiteChrome.tsx'
import { APP_VERSION, GITHUB_URL } from './scroll.ts'

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden border-b border-line">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-14 sm:px-6 md:pt-16 lg:grid-cols-[1fr_1.1fr] lg:gap-6 lg:pb-20">
        <div>
          <p className="mb-5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11.5px] tracking-widest text-ink-3 uppercase">
            <span className="text-oak-ink">오픈소스</span>
            <span aria-hidden>/</span>
            <span>로컬 우선</span>
            <span aria-hidden>/</span>
            <span>인테리어 + IoT</span>
            <span aria-hidden>/</span>
            <span className="rounded bg-oak-soft px-1.5 py-0.5 text-oak-ink normal-case">{APP_VERSION} 실험 단계</span>
          </p>
          <h1 id="hero-title" className="text-[38px] leading-[1.15] font-extrabold tracking-[-0.03em] text-balance sm:text-[52px]">
            사진으로 읽고,
            <br />
            구석구석 고르고,
            <br />
            <span className="jb-caret relative whitespace-nowrap">
              집을 <span className="bg-[linear-gradient(transparent_62%,var(--color-oak-soft)_62%)]">똑똑하게.</span>
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-[16.5px] leading-relaxed text-ink-2 text-pretty">
            집사는 집 전체를 사진과 평면도로 옮겨, 방마다 <b className="font-semibold text-ink">자리</b>를 나누고 자리마다 원하는 제품을 하나씩 고르게 해 줍니다. 조명·센서·허브까지 IoT를 설계해 미리 돌려 보고,
            견적과 공정표로 정리해요. 모든 데이터는 내 브라우저에만 남습니다.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-2.5">
            <a href={href('/app')} className="inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-4.5 text-[15px] font-semibold text-paper shadow-pop hover:bg-ink-2">
              데모 집 열어보기
              <span aria-hidden>→</span>
            </a>
            <a
              href={href('/app/photos')}
              className="inline-flex h-11 items-center rounded-lg bg-surface px-4.5 text-[15px] font-semibold text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)] hover:bg-oak-soft"
            >
              내 집 시작하기
            </a>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-[14px] font-medium text-ink-2 hover:bg-sunken">
              <GithubIcon />
              소스 보기
              <span className="sr-only">(GitHub, 새 탭)</span>
            </a>
          </div>
          <dl className="mt-9 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-5 font-mono text-[11.5px] text-ink-3">
            <div>
              <dt className="tracking-wider uppercase">가입</dt>
              <dd className="mt-1 font-sans text-[15px] font-semibold text-ink">필요 없음</dd>
            </div>
            <div>
              <dt className="tracking-wider uppercase">서버 저장</dt>
              <dd className="mt-1 font-sans text-[15px] font-semibold text-ink">없음</dd>
            </div>
            <div>
              <dt className="tracking-wider uppercase">라이선스</dt>
              <dd className="mt-1 font-sans text-[15px] font-semibold text-ink">MIT</dd>
            </div>
          </dl>
        </div>
        <figure className="relative">
          <div className="bg-grid relative rounded-[18px] p-3 shadow-pop ring-1 ring-line sm:p-5">
            <HeroPlan className="h-auto w-full" />
          </div>
          <figcaption className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11.5px] text-ink-3">
            <Legend swatch="border-[3px] border-oak bg-surface">가구·마감 자리</Legend>
            <Legend swatch="bg-volt">IoT 기기</Legend>
            <Legend swatch="bg-ink rounded-[3px]">허브·보더 라우터</Legend>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

function Legend({ swatch, children }: { swatch: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cx('inline-block size-2.5 rounded-full', swatch)} />
      {children}
    </span>
  )
}
