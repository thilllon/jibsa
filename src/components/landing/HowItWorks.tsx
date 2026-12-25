import type { ComponentType } from 'react'
import { href } from '../../lib/router.ts'
import { Section, SectionHead } from './Section.tsx'
import { BudgetArt, IotArt, PhotoArt, PlanArt, SpotArt } from './StepArt.tsx'

const STEPS: { title: string; body: string; Art: ComponentType; to: string; cta: string }[] = [
  {
    title: '사진',
    body: '방마다 모서리에서 대각선으로 2~4장. 원하면 내 API 키로 AI가 방 종류, 마감 상태, 들어갈 만한 자리를 제안해요.',
    Art: PhotoArt,
    to: '/app/photos',
    cta: '사진 화면',
  },
  {
    title: '평면도',
    body: '사진을 옆에 두고 방을 그리고 문·창을 놓아요. 치수는 cm 단위, 그린 즉시 3D로 확인할 수 있어요.',
    Art: PlanArt,
    to: '/app/plan',
    cta: '평면도 화면',
  },
  {
    title: '자리별 제품',
    body: '소파 자리, 현관 조명 자리, 욕실 수전 자리처럼 집을 자리로 쪼개고, 자리마다 후보를 모아 비교한 뒤 하나를 골라요.',
    Art: SpotArt,
    to: '/app/spots',
    cta: '자리 화면',
  },
  {
    title: 'IoT 설계·시뮬레이션',
    body: '고른 기기의 통신 방식, 허브·보더 라우터, 중성선 필요 여부를 점검하고, 자동화를 만들어 하루를 미리 돌려 봐요.',
    Art: IotArt,
    to: '/app/iot',
    cta: 'IoT 화면',
  },
  {
    title: '견적·공정표',
    body: '고른 제품과 마감 면적으로 예산을 합산하고, 공종 순서에 맞춘 공정표 초안을 만들어요. 업체와 이야기할 출발점이에요.',
    Art: BudgetArt,
    to: '/app/budget',
    cta: '견적 화면',
  },
]

export function HowItWorks() {
  return (
    <Section id="how">
      <SectionHead id="how" no="01" kicker="동작 방식" title="어떻게 동작하나요">
        현장에서 실측하고 도면을 그리고 자재를 고르는 순서를 그대로 따라가요. 어느 단계에서 시작해도 되고, 언제든 돌아가 고칠 수 있어요.
      </SectionHead>
      <ol className="grid gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-col bg-surface p-5">
            <div className="mb-4 flex items-baseline justify-between font-mono text-[11.5px] text-ink-3">
              <span className="text-[22px] font-bold text-ink">{String(i + 1).padStart(2, '0')}</span>
              <span>STEP</span>
            </div>
            <div className="mb-4 max-w-60 rounded-lg bg-paper p-2 sm:max-w-none">
              <s.Art />
            </div>
            <h3 className="text-[17px] font-bold tracking-tight">{s.title}</h3>
            <p className="mt-1.5 flex-1 text-[14px] leading-relaxed text-ink-2">{s.body}</p>
            <a href={href(s.to)} className="mt-4 self-start text-[13px] font-medium text-oak-ink underline decoration-oak/50 underline-offset-4 hover:decoration-oak">
              {s.cta} 보기<span aria-hidden> →</span>
            </a>
          </li>
        ))}
      </ol>
    </Section>
  )
}
