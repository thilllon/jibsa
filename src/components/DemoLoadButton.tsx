import { useState, type ReactNode } from 'react'
import { describeHomeData, homeHasUserData, useStore } from '../store.ts'
import { Button } from './ui.tsx'

type ButtonProps = Parameters<typeof Button>[0]

/**
 * '데모 불러오기' 버튼. 모든 화면이 이것을 쓴다.
 * 지금 집에 사용자가 만든 데이터가 있으면 무엇이 사라지는지 보여 주고 한 번 더 묻는다.
 * API 키·모델 유지와 안 쓰게 된 사진 정리는 store.loadDemo가 맡는다.
 */
export function DemoLoadButton({
  children = '데모 집 불러오기',
  variant,
  size,
  onLoaded,
}: {
  children?: ReactNode
  variant?: ButtonProps['variant']
  size?: ButtonProps['size']
  onLoaded?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const lost = useStore((s) => (confirming ? describeHomeData(s.home) : ''))

  const load = () => {
    useStore.getState().loadDemo()
    setConfirming(false)
    onLoaded?.()
  }
  const onClick = () => {
    if (homeHasUserData(useStore.getState().home)) setConfirming(true)
    else load()
  }

  if (confirming) {
    return (
      <span className="flex basis-full flex-wrap items-center justify-center gap-2">
        <span role="alert" className="basis-full text-[13px] font-medium text-brick">
          지금 집{lost ? `의 ${lost}` : ''}이 데모로 바뀌어요. 되돌릴 수 없어요. 계속할까요?
        </span>
        <Button variant="danger" size={size} onClick={load}>
          데모로 바꾸기
        </Button>
        <Button variant="ghost" size={size} onClick={() => setConfirming(false)}>
          취소
        </Button>
      </span>
    )
  }
  return (
    <Button variant={variant} size={size} onClick={onClick}>
      {children}
    </Button>
  )
}
