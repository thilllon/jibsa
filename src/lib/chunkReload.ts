import { lazy, type ComponentType } from 'react'

/**
 * 새 버전을 배포하면 해시가 바뀐 옛 청크는 404가 된다. 탭을 열어 둔 채 다른 화면으로 가면 동적 import가 실패한다.
 * 그때 한 번만 새로고침해서 새 index.html과 청크를 받는다. 새로고침 직후에도 또 실패하면(진짜 네트워크 문제 등)
 * 다시 새로고침하지 않고 에러 경계가 안내를 보여 준다. 무한 새로고침을 막으려고 마지막 시각을 sessionStorage에 남긴다.
 */

const RELOAD_KEY = 'jibsa:chunk-reload-at'
/** 이 시간 안에 이미 자동 새로고침을 했다면 또 하지 않는다 */
const RELOAD_COOLDOWN_MS = 30_000

let reloading = false

/** 동적 import·CSS preload 실패처럼 보이는 오류인가 (브라우저마다 문구가 다르다) */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const text = `${error.name} ${error.message}`
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError|Loading chunk .* failed/i.test(text)
}

/** 최근에 자동 새로고침을 하지 않았으면 기록을 남기고 새로고침한다. 새로고침했으면 true */
export function reloadOnce(now = Date.now()): boolean {
  if (reloading) return true
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (now - last < RELOAD_COOLDOWN_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(now))
  } catch {
    // sessionStorage를 못 쓰면 반복 여부를 알 수 없으니 자동 새로고침을 하지 않는다
    return false
  }
  reloading = true
  window.location.reload()
  return true
}

/** Vite가 preload에 실패하면 내는 이벤트. 새로고침할 거면 오류를 던지지 않게 막는다 */
export function installPreloadErrorReload(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnce()) event.preventDefault()
  })
}

/** React.lazy + 청크 로드 실패 때 한 번 새로고침. 이미 새로고침했으면 오류를 그대로 던져 에러 경계에 맡긴다 */
export function lazyWithReload<T extends ComponentType>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((error: unknown) => {
      if (isChunkLoadError(error) && reloadOnce()) return new Promise<never>(() => {})
      throw error
    }),
  )
}
