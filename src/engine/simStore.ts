import { create } from 'zustand'
import type { SimLogEntry, SimWorld } from '../types.ts'
import { useStore } from '../store.ts'
import { initialWorld, step, syncWorld, type SimEvent } from './simulator.ts'
import { todayISO } from './sun.ts'

/**
 * IoT 시뮬레이터의 현재 세계 상태. IoT 화면이 굴리고, 3D 화면은 world.minute·world.devices를 읽어 조명을 켠다.
 * 집 데이터는 항상 useStore.getState().home 을 그대로 쓴다 (따로 복사하지 않는다).
 */

export type SimSpeed = 1 | 10 | 60

interface SimState {
  world: SimWorld
  log: SimLogEntry[]
  playing: boolean
  /** 실제 1초에 흐르는 시뮬레이션 분 */
  speed: SimSpeed
  /** 일출·일몰 계산 날짜 YYYY-MM-DD */
  date: string

  setWorld: (w: SimWorld) => void
  pushLog: (entries: SimLogEntry[]) => void
  clearLog: () => void

  dispatch: (event: SimEvent) => void
  /** 모든 기기를 기본 상태로, 시각은 minute(기본: 지금 시각)으로 */
  reset: (minute?: number) => void
  /** 집에 생기거나 사라진 기기를 세계에 반영 (나머지 상태 유지) */
  sync: () => void
  play: () => void
  pause: () => void
  setSpeed: (s: SimSpeed) => void
  setDate: (d: string) => void
}

const LOG_LIMIT = 300
const FRAME_MS = 250

let timer: ReturnType<typeof setInterval> | undefined
let carry = 0

export const useSim = create<SimState>()((set, get) => ({
  world: { minute: 15 * 60, home: true, devices: {}, pending: [] },
  log: [],
  playing: false,
  speed: 10,
  date: todayISO(),

  setWorld: (world) => set({ world }),
  pushLog: (entries) => {
    if (entries.length) set((s) => ({ log: [...s.log, ...entries].slice(-LOG_LIMIT) }))
  },
  clearLog: () => set({ log: [] }),

  dispatch: (event) => {
    const home = useStore.getState().home
    const { lat, lng } = home.settings
    // 기기 목록이 바뀌었을 수 있으니 먼저 맞춘다
    const base = syncWorld(home, get().world)
    const r = step(home, base, event, { lat, lng, dateISO: get().date })
    set({ world: r.world })
    get().pushLog(r.log)
  },

  reset: (minute) => {
    const now = new Date()
    const m = minute ?? now.getHours() * 60 + now.getMinutes()
    set({ world: initialWorld(useStore.getState().home, m), log: [] })
  },

  sync: () => {
    const cur = get().world
    const next = syncWorld(useStore.getState().home, cur)
    if (next !== cur) set({ world: next })
  },

  play: () => {
    if (timer) return
    carry = 0
    timer = setInterval(() => {
      carry += (get().speed * FRAME_MS) / 1000
      const whole = Math.floor(carry)
      if (!whole) return
      carry -= whole
      get().dispatch({ type: 'tick', minutes: whole })
    }, FRAME_MS)
    set({ playing: true })
  },

  pause: () => {
    clearInterval(timer)
    timer = undefined
    set({ playing: false })
  },

  setSpeed: (speed) => set({ speed }),
  setDate: (date) => set({ date }),
}))

// 자리·제품이 바뀌면 시뮬레이터 기기 목록도 맞춘다 (IoT 화면이 닫혀 있어도 3D가 같은 상태를 보도록)
useStore.subscribe((s, prev) => {
  if (s.home.spots !== prev.home.spots || s.home.products !== prev.home.products) useSim.getState().sync()
})
