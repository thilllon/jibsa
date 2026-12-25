import { useState } from 'react'
import { describeHomeData, homeHasUserData, useStore } from '../../store.ts'
import { Button, Card } from '../ui.tsx'

const TIPS: { icon: string; title: string; body: string }[] = [
  { icon: '📐', title: '모서리에서 대각선으로', body: '방 모서리에 서서 반대편 모서리를 향해 찍으면 벽 두 면과 바닥·천장이 한 장에 들어와요.' },
  { icon: '🔁', title: '방마다 2~4장', body: '마주 보는 모서리에서 한 장씩, 창과 문이 잘 보이게 한 장 더.' },
  { icon: '📏', title: '가로로, 조금 높게', body: '가슴 높이에서 0.5배 광각이 있으면 써 주세요. 천장과 바닥 끝선이 보이면 크기 추정이 정확해져요.' },
  { icon: '💡', title: '불은 켜고, 낮에', body: '조명·스위치·콘센트 위치가 보여야 IoT 자리를 잡기 좋아요.' },
  { icon: '🔍', title: '하자는 따로 가까이', body: '곰팡이·결로·누수 흔적·들뜬 몰딩은 가까이서 한 장 더.' },
  { icon: '🔒', title: '위치정보는 지워요', body: '올릴 때 사진을 줄이고 EXIF(GPS 포함)를 지운 뒤 이 브라우저에만 저장해요.' },
]

/** 사진이 하나도 없을 때: 찍는 법 + 데모 */
export function ShootingGuide() {
  const hasRooms = useStore((s) => s.home.rooms.length > 0)
  const [confirming, setConfirming] = useState(false)
  const lost = useStore((s) => (confirming ? describeHomeData(s.home) : ''))
  // 키·모델 유지와 사진 정리는 store.loadDemo가 한다
  const loadDemo = () => {
    if (!confirming && homeHasUserData(useStore.getState().home)) return setConfirming(true)
    setConfirming(false)
    useStore.getState().loadDemo()
  }
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-[17px] font-bold tracking-tight">집 전체를 방마다 2~4장, 모서리에서 대각선으로 찍어주세요</h2>
      <p className="mt-1 text-[13.5px] text-ink-3">
        사진을 방별로 나누고, 사진 위에 핀을 찍어 “여기에 무엇이 들어갈지” 자리를 만들어요. API 키가 있으면 AI가 크기·마감 상태·하자를 읽고 자리를 제안해요.
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TIPS.map((t) => (
          <li key={t.title} className="flex gap-2.5 rounded-lg bg-sunken/60 p-3">
            <span aria-hidden className="text-lg leading-6">
              {t.icon}
            </span>
            <div>
              <p className="text-[13.5px] font-semibold">{t.title}</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-3">{t.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
        {confirming ? (
          <>
            <span role="alert" className="font-medium text-brick">
              지금 집{lost ? `의 ${lost}` : ''}이 데모로 바뀌어요. 계속할까요?
            </span>
            <Button variant="danger" size="sm" onClick={loadDemo}>
              데모로 바꾸기
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              취소
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" size="sm" onClick={loadDemo}>
              데모 사진 보기
            </Button>
            <span>{hasRooms ? '방은 이미 있으니 사진만 올려도 돼요.' : '방이 없어도 괜찮아요. AI 분석 결과로 방을 만들 수 있어요.'}</span>
          </>
        )}
      </div>
    </Card>
  )
}
