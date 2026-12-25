import { useEffect, useState, type RefObject } from 'react'
import { Canvas } from '@react-three/fiber'
import { NeutralToneMapping, type WebGLRenderer } from 'three'
import type { Id, Spot } from '../../types.ts'
import { useStore } from '../../store.ts'
import { useSim } from '../../engine/simStore.ts'
import { Button } from '../ui.tsx'
import { hasWebGL, ThreeErrorBoundary } from './ErrorBoundary.tsx'
import { Home3D } from './Home3D.tsx'
import { RoomJump, TimeBar, TopBar, WalkPad } from './Overlays.tsx'
import { useView } from './viewStore.ts'

/** 데스크톱(정밀 포인터 + 넓은 화면)에서만 그림자를 켠다 */
function useDesktop(): boolean {
  const q = '(pointer: fine) and (min-width: 1024px)'
  const [v, setV] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q)?.matches)
  useEffect(() => {
    const m = window.matchMedia?.(q)
    if (!m) return
    const fn = () => setV(m.matches)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, [])
  return !!v
}

export function Viewer({ glRef }: { glRef: RefObject<WebGLRenderer | null> }) {
  const home = useStore((s) => s.home)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const minute = useSim((s) => s.world.minute)
  const devices = useSim((s) => s.world.devices)
  const mode = useView((s) => s.mode)
  const cutaway = useView((s) => s.cutaway)
  const labels = useView((s) => s.labels)
  const lightMode = useView((s) => s.lightMode)
  const flyTo = useView((s) => s.flyTo)
  const setHover = useView((s) => s.setHover)
  const desktop = useDesktop()
  const [webgl] = useState(hasWebGL)

  // 화면을 떠나면 마우스 커서·hover 정리
  useEffect(
    () => () => {
      document.body.style.cursor = ''
      setHover(undefined)
    },
    [setHover],
  )

  const onSelectSpot = (s: Spot) => select({ spotId: s.id, roomId: s.roomId })
  const onSelectRoom = (id: Id) => select({ roomId: id })
  const jump = (id: Id) => {
    flyTo(id)
    select({ roomId: id })
  }

  const fallback = (msg: string, retry?: () => void) => (
    <div className="grid h-full place-items-center p-6 text-center">
      <div className="max-w-sm">
        <p className="font-semibold">3D를 그릴 수 없어요</p>
        <p className="mt-1 text-sm text-ink-3">{msg}</p>
        {retry && (
          <Button size="sm" className="mt-3" onClick={retry}>
            다시 시도
          </Button>
        )}
      </div>
    </div>
  )

  return (
    <div className="relative h-[min(74dvh,780px)] min-h-[380px] w-full overflow-hidden rounded-xl bg-[#1b2430] shadow-card" aria-label="집 3D 보기" role="region">
      {!webgl ? (
        fallback('이 브라우저나 기기에서 WebGL을 쓸 수 없어요. 하드웨어 가속을 켜거나 다른 브라우저로 열어 보세요. 평면도와 다른 화면은 그대로 쓸 수 있어요.')
      ) : (
        <ThreeErrorBoundary fallback={(e, retry) => fallback(`그리는 중 문제가 생겼어요: ${e.message}`, retry)}>
          <Canvas
            shadows={desktop}
            dpr={[1, desktop ? 2 : 1.5]}
            gl={{ preserveDrawingBuffer: true, antialias: true }}
            onCreated={({ gl }) => {
              gl.toneMapping = NeutralToneMapping
              glRef.current = gl
            }}
            onPointerMissed={() => setHover(undefined)}
          >
            <Home3D
              home={home}
              mode={mode}
              cutaway={cutaway}
              labels={labels}
              lightMode={lightMode}
              minute={minute}
              devices={devices}
              selectedRoomId={selection.roomId}
              selectedSpotId={selection.spotId}
              shadows={desktop}
              onSelectSpot={onSelectSpot}
              onSelectRoom={onSelectRoom}
              onFly={jump}
            />
          </Canvas>
        </ThreeErrorBoundary>
      )}

      {webgl && (
        <>
          <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2">
            <TopBar />
            <RoomJump rooms={home.rooms} current={selection.roomId} onJump={jump} />
          </div>
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
              <Hint mode={mode} />
              <TimeBar />
            </div>
            {mode === 'walk' && <WalkPad />}
          </div>
        </>
      )}
    </div>
  )
}

function Hint({ mode }: { mode: string }) {
  const text =
    mode === 'walk'
      ? 'WASD·방향키로 걷기 · 끌어서 둘러보기 · Shift 빠르게'
      : mode === 'top'
        ? '끌어서 이동 · 휠·핀치로 확대 · 바닥을 두 번 누르면 그 방으로'
        : '끌어서 돌리기 · 휠로 확대 · 오른쪽 끌기로 이동 · 바닥을 두 번 누르면 그 방으로'
  return <p className="hidden rounded-md bg-ink/70 px-2 py-1 text-[11.5px] text-paper sm:block">{text}</p>
}
