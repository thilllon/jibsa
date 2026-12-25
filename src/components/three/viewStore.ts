import { create } from 'zustand'
import type { Id } from '../../types.ts'

/** 3D 화면 안에서만 쓰는 보기 상태 (저장하지 않는다) */

export type CameraMode = 'dollhouse' | 'walk' | 'top'
export type LightMode = 'sim' | 'on' | 'off'

interface ViewState {
  mode: CameraMode
  /** 돌하우스에서 벽을 허리 높이로 잘라 보기 */
  cutaway: boolean
  labels: boolean
  lightMode: LightMode
  hoverId?: Id
  /** 방으로 날아가기 요청. n이 바뀔 때마다 한 번 */
  fly?: { roomId: Id; n: number }
  setMode: (m: CameraMode) => void
  setCutaway: (v: boolean) => void
  setLabels: (v: boolean) => void
  setLightMode: (m: LightMode) => void
  setHover: (id?: Id) => void
  flyTo: (roomId: Id) => void
}

export const useView = create<ViewState>()((set) => ({
  mode: 'dollhouse',
  cutaway: true,
  labels: true,
  lightMode: 'sim',
  setMode: (mode) => set({ mode, hoverId: undefined }),
  setCutaway: (cutaway) => set({ cutaway }),
  setLabels: (labels) => set({ labels }),
  setLightMode: (lightMode) => set({ lightMode }),
  setHover: (hoverId) => set((s) => (s.hoverId === hoverId ? s : { hoverId })),
  flyTo: (roomId) => set((s) => ({ fly: { roomId, n: (s.fly?.n ?? 0) + 1 } })),
}))

/** 걷기 입력: 키보드·화면 버튼이 쓰고 매 프레임 읽는다 (React 렌더와 무관) */
export const walkInput = { fwd: 0, back: 0, left: 0, right: 0, run: false }

/** 돌하우스 단면 높이 cm */
export const CUTAWAY_HEIGHT = 110
/** 걷기 눈높이 cm */
export const EYE_HEIGHT = 160
/** cm → m */
export const S = 0.01
