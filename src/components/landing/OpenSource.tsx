import { GithubIcon } from './SiteChrome.tsx'
import { APP_VERSION, CLONE_COMMANDS, GITHUB_URL, sectionHref } from './scroll.ts'
import { Section, SectionHead } from './Section.tsx'

const STACK = ['React 19', 'TypeScript', 'Vite', 'Tailwind CSS 4', 'zustand + immer', 'IndexedDB (idb-keyval)', 'three.js · react-three-fiber', 'zod', 'Vitest']

const WAYS: { title: string; body: string }[] = [
  { title: '제품 데이터 보태기', body: '실제로 써 본 조명·스위치·센서의 정확한 사양(통신 방식, 중성선, 로컬 제어)을 기본 카탈로그에 더해 주세요.' },
  { title: '버그와 불편 알리기', body: '어느 화면에서 무엇을 했을 때 어떻게 됐는지 적어 이슈로 남겨 주세요. 재현 순서가 있으면 금방 고쳐요.' },
  { title: '코드 기여', body: '계산 로직은 순수 함수와 테스트로 되어 있어 작은 단위로 고치기 좋아요. CONTRIBUTING.md에 순서가 있어요.' },
]

export function OpenSource() {
  return (
    <Section id="opensource">
      <SectionHead id="opensource" no="04" kicker="오픈소스" title="MIT 라이선스, 누구나 고쳐 쓸 수 있게">
        집사는 GitHub 공개 저장소에서 개발해요. 지금은 {APP_VERSION} 실험 단계라 화면과 데이터 형식이 바뀔 수 있어요. 우리 집에 맞게 고쳐 써도 되고, 더 나아진 부분은 다시 나눠 주세요.
      </SectionHead>
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-xl bg-ink text-paper shadow-pop">
            <div className="flex items-center gap-1.5 border-b border-paper/10 px-4 py-2.5">
              <span className="size-2.5 rounded-full bg-paper/25" />
              <span className="size-2.5 rounded-full bg-paper/25" />
              <span className="size-2.5 rounded-full bg-paper/25" />
              <span className="ml-2 font-mono text-[11.5px] text-paper/60">terminal</span>
            </div>
            <pre className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-relaxed">
              <code>
                {CLONE_COMMANDS.map((c) => (
                  <span key={c}>
                    <span className="text-oak">$</span> {c}
                    {'\n'}
                  </span>
                ))}
                <span className="text-oak">$</span> pnpm i
                {'\n'}
                <span className="text-oak">$</span> pnpm dev
                {'\n'}
                <span className="text-volt">→</span> http://127.0.0.1:5400
              </code>
            </pre>
          </div>
          <div>
            <h3 className="mb-2 font-mono text-[11.5px] tracking-widest text-ink-3 uppercase">기술 스택</h3>
            <ul className="flex flex-wrap gap-1.5">
              {STACK.map((s) => (
                <li key={s} className="rounded-md bg-surface px-2 py-1 font-mono text-[12px] text-ink-2 ring-1 ring-line">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div>
          <ul className="flex flex-col divide-y divide-line border-y border-line">
            {WAYS.map((w, i) => (
              <li key={w.title} className="grid grid-cols-[32px_1fr] gap-2 py-4">
                <span className="font-mono text-[13px] font-bold text-oak-ink">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="text-[15.5px] font-bold">{w.title}</h3>
                  <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{w.body}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-3.5 text-[14px] font-medium text-paper hover:bg-ink-2">
              <GithubIcon />
              GitHub에서 보기
              <span className="sr-only">(새 탭)</span>
            </a>
            <a
              href={sectionHref('/docs', 'contribute')}
              className="inline-flex h-10 items-center rounded-lg bg-surface px-3.5 text-[14px] font-medium shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-sunken"
            >
              기여 안내
            </a>
          </div>
        </div>
      </div>
    </Section>
  )
}
