import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
const reload = vi.fn()

beforeEach(() => {
  store.clear()
  reload.mockClear()
  vi.resetModules()
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  })
  vi.stubGlobal('window', { location: { reload } })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('청크 로드 실패 새로고침', () => {
  it('브라우저별 동적 import 실패 문구를 알아본다', async () => {
    const { isChunkLoadError } = await import('./chunkReload.ts')
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Plan-OLD.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module: https://x/a.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/Landing.css'))).toBe(true)
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false)
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false)
  })

  it('한 번만 새로고침하고, 새로고침 직후 또 실패하면 하지 않는다', async () => {
    const first = await import('./chunkReload.ts')
    expect(first.reloadOnce(1_000_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    // 새로고침 뒤 = 새 모듈 인스턴스, sessionStorage 기록은 남아 있다
    vi.resetModules()
    const after = await import('./chunkReload.ts')
    expect(after.reloadOnce(1_000_000 + 5_000)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    // 한참 뒤의 새 배포에는 다시 한 번 새로고침한다
    expect(after.reloadOnce(1_000_000 + 60_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('sessionStorage를 못 쓰면 반복을 막을 수 없으니 새로고침하지 않는다', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {},
    })
    const { reloadOnce } = await import('./chunkReload.ts')
    expect(reloadOnce()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
