import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Photo } from '../../types.ts'

// 사진 id별로 직접 끝내거나 실패시킬 수 있는 가짜 분석
const pending = new Map<string, { resolve: () => void; signal?: AbortSignal }>()
const calls: string[] = []
vi.mock('../../lib/ai.ts', () => ({
  analyzePhoto: (photo: Photo, opts: { signal?: AbortSignal }) => {
    calls.push(photo.id)
    return new Promise((resolve, reject) => {
      pending.set(photo.id, { resolve: () => resolve({ model: 'm', analyzedAt: '', roomKind: 'other', summary: photo.id, surfaces: [], existingItems: [], suggestedSpots: [], issues: [] }), signal: opts.signal })
      opts.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    })
  },
}))

const { useAnalysisQueue } = await import('./analysisQueue.ts')
const { useStore } = await import('../../store.ts')

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('analysisQueue', () => {
  let A: string
  let B: string
  beforeEach(() => {
    calls.length = 0
    pending.clear()
    useAnalysisQueue.setState({ queue: [], running: undefined, errors: {}, done: 0, total: 0 })
    const photos = useStore.getState().home.photos
    A = photos[0]!.id
    B = photos[1]!.id
  })

  it('취소 직후 새로 넣은 사진이 사라지지 않는다', async () => {
    const q = useAnalysisQueue.getState()
    q.enqueue([A])
    await tick()
    expect(useAnalysisQueue.getState().running).toBe(A)
    q.cancel()
    expect(useAnalysisQueue.getState().running).toBeUndefined()
    q.enqueue([B])
    await tick()
    expect(calls).toEqual([A, B])
    expect(useAnalysisQueue.getState().running).toBe(B)
    pending.get(B)!.resolve()
    await tick()
    const s = useAnalysisQueue.getState()
    expect(s.running).toBeUndefined()
    expect(s.queue).toEqual([])
    expect(s.done).toBe(1)
    expect(useStore.getState().home.photos.find((p) => p.id === B)!.analysis?.summary).toBe(B)
  })

  it('취소 직후 같은 사진을 다시 넣어도 돈다', async () => {
    const q = useAnalysisQueue.getState()
    q.enqueue([A])
    await tick()
    q.cancel()
    q.enqueue([A])
    await tick()
    expect(calls).toEqual([A, A])
    expect(useAnalysisQueue.getState().running).toBe(A)
    pending.get(A)!.resolve()
    await tick()
    expect(useAnalysisQueue.getState().running).toBeUndefined()
  })

  it('취소된 요청이 늦게 성공해도 결과를 쓰지 않는다', async () => {
    const q = useAnalysisQueue.getState()
    const before = useStore.getState().home.photos.find((p) => p.id === A)!.analysis
    q.enqueue([A])
    await tick()
    const first = pending.get(A)!
    q.cancel()
    q.enqueue([B])
    await tick()
    first.resolve() // 이미 abort로 reject된 Promise라 무시되지만, 무시 안 되는 구현이어도 상태는 그대로여야 한다
    await tick()
    expect(useStore.getState().home.photos.find((p) => p.id === A)!.analysis).toBe(before)
    expect(useAnalysisQueue.getState().running).toBe(B)
  })
})
