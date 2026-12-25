import { create } from 'zustand'
import type { Id } from '../../types.ts'
import { useStore } from '../../store.ts'
import { analyzePhoto } from '../../lib/ai.ts'
import { ROOM_KIND_LABEL } from '../../lib/labels.ts'

/**
 * AI 분석 대기열. 한 번에 한 장씩(비용·속도 제한 때문에) 순서대로 돌린다.
 * 화면을 옮겨도 계속 돌도록 컴포넌트 밖 상태로 둔다.
 */
interface QueueState {
  running?: Id
  queue: Id[]
  errors: Record<Id, string>
  /** 이번 묶음 진행 (n / total) */
  done: number
  total: number
  enqueue: (ids: Id[]) => void
  cancel: () => void
  clearError: (id: Id) => void
}

let controller: AbortController | undefined
/** 취소할 때마다 늘린다. 옛 pump는 자기 세대가 아니면 상태를 건드리지 않고 끝난다 */
let generation = 0

export const useAnalysisQueue = create<QueueState>()((set, get) => ({
  queue: [],
  errors: {},
  done: 0,
  total: 0,
  enqueue: (ids) => {
    const s = get()
    const fresh = ids.filter((id) => id !== s.running && !s.queue.includes(id))
    if (!fresh.length) return
    const idle = !s.running && !s.queue.length
    const errors = { ...s.errors }
    for (const id of fresh) delete errors[id]
    set({ queue: [...s.queue, ...fresh], errors, total: (idle ? 0 : s.total) + fresh.length, done: idle ? 0 : s.done })
    if (idle) void pump()
  },
  cancel: () => {
    generation++
    set({ queue: [], running: undefined })
    controller?.abort()
    controller = undefined
  },
  clearError: (id) => {
    const errors = { ...get().errors }
    delete errors[id]
    set({ errors })
  },
}))

async function pump() {
  const q = useAnalysisQueue
  const gen = generation
  const stale = () => gen !== generation
  for (;;) {
    if (stale()) return
    const [id, ...rest] = q.getState().queue
    if (!id) {
      q.setState({ running: undefined })
      return
    }
    q.setState({ running: id, queue: rest })
    const home = useStore.getState().home
    const photo = home.photos.find((p) => p.id === id)
    if (!photo) {
      q.setState((s) => ({ done: s.done + 1 }))
      continue
    }
    const room = home.rooms.find((r) => r.id === photo.roomId)
    const mine = new AbortController()
    controller = mine
    try {
      const analysis = await analyzePhoto(photo, {
        apiKey: home.settings.anthropicApiKey ?? '',
        model: home.settings.aiModel,
        roomHint: room ? `${room.name} (${ROOM_KIND_LABEL[room.kind]})` : undefined,
        signal: mine.signal,
      })
      if (stale()) return
      useStore.getState().updatePhoto(id, { analysis })
    } catch (e) {
      // 취소된 뒤의 결과·오류는 새 대기열에 섞지 않는다
      if (stale()) return
      const err = e instanceof Error ? e : new Error(String(e))
      if (err.name === 'AbortError') {
        q.setState({ queue: [], running: undefined })
        return
      }
      q.setState((s) => ({ errors: { ...s.errors, [id]: err.message } }))
      // 키 오류면 남은 사진도 똑같이 실패하니 멈춘다
      if (/API 키|권한|크레딧/.test(err.message)) q.setState({ queue: [] })
    } finally {
      if (controller === mine) controller = undefined
    }
    q.setState((s) => ({ done: s.done + 1 }))
  }
}
