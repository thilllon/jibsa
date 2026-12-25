import { useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { useStore } from '../store.ts'
import { useSim } from '../engine/simStore.ts'
import { href } from '../lib/router.ts'
import { minuteToHHMM } from '../lib/util.ts'
import { Button, EmptyState, PageHeader } from '../components/ui.tsx'
import { DemoLoadButton } from '../components/DemoLoadButton.tsx'
import { Viewer } from '../components/three/Viewer.tsx'
import { SidePanel } from '../components/three/SidePanel.tsx'

/** 3D 화면: 집 전체를 돌하우스·방 안·평면 위로 보고, 자리를 눌러 제품을 고른다 */
export default function ThreeD() {
  const roomCount = useStore((s) => s.home.rooms.length)
  const spotCount = useStore((s) => s.home.spots.length)
  const hasPanel = useStore((s) => !!(s.selection.spotId || s.selection.roomId))
  const glRef = useRef<WebGLRenderer | null>(null)
  const [saving, setSaving] = useState(false)

  const screenshot = () => {
    const gl = glRef.current
    if (!gl) return
    setSaving(true)
    try {
      const url = gl.domElement.toDataURL('image/png')
      const a = document.createElement('a')
      const m = minuteToHHMM(useSim.getState().world.minute).replace(':', '')
      a.href = url
      a.download = `jibsa-3d-${new Date().toISOString().slice(0, 10)}-${m}.png`
      a.click()
    } finally {
      setSaving(false)
    }
  }

  if (roomCount === 0) {
    return (
      <div>
        <PageHeader title="3D" sub="평면도를 입체로 둘러보고, 자리를 눌러 제품을 골라요." />
        <EmptyState
          title="아직 방이 없어요"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <a href={href('/app/plan')} className="inline-flex h-10 items-center rounded-lg bg-ink px-3.5 text-sm font-medium text-paper hover:bg-ink-2">
                평면도 그리기
              </a>
              <DemoLoadButton>데모 불러오기</DemoLoadButton>
            </div>
          }
        >
          평면도에서 방을 그리면 벽·문·창이 자동으로 세워져요. 먼저 데모 집으로 둘러봐도 좋아요.
        </EmptyState>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="3D"
        sub={`방 ${roomCount}개 · 자리 ${spotCount}곳. 자리를 누르면 옆에서 제품을 고를 수 있어요.`}
        actions={
          <Button size="sm" onClick={screenshot} disabled={saving} aria-label="지금 화면을 PNG로 저장">
            📸 화면 저장
          </Button>
        }
      />
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          <Viewer glRef={glRef} />
        </div>
        {hasPanel && (
          <aside className="w-full shrink-0 xl:sticky xl:top-5 xl:max-h-[calc(100dvh-2.5rem)] xl:w-[380px] xl:overflow-y-auto" aria-label="선택한 자리·방">
            <SidePanel />
          </aside>
        )}
      </div>
    </div>
  )
}
