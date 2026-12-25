import { useSyncExternalStore } from 'react'

/** 해시 라우터: #/app/plan → "/app/plan". 정적 호스팅에서 새로고침해도 깨지지 않는다. */
function read(): string {
  const h = window.location.hash.replace(/^#/, '')
  return h.split('?')[0] || '/'
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, read, () => '/')
}

/** 해시 뒤 ?a=1 같은 쿼리 */
export function useQuery(): URLSearchParams {
  const h = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  const q = h.includes('?') ? h.slice(h.indexOf('?') + 1) : ''
  return new URLSearchParams(q)
}

export function navigate(path: string) {
  window.location.hash = path
}

export function href(path: string): string {
  return `#${path}`
}
