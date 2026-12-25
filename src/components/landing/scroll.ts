import { useEffect } from 'react'
import type { MouseEvent } from 'react'

/**
 * 해시 라우터(#/docs)를 쓰기 때문에 <a href="#id"> 같은 페이지 안 앵커는 라우트를 바꿔버린다.
 * 대신 #/docs?s=id 형태로 주소를 남기고 직접 스크롤한다. 공유한 링크로 들어와도 같은 위치로 간다.
 */

/** 공개 저장소 루트. 저장소를 옮기면 이 값만 바꾸면 된다 */
export const GITHUB_URL = 'https://github.com/thilllon/jibsa'

/** 저장소 안 파일 링크 (예: blobUrl('LICENSE')). /tree/ 리다이렉트에 기대지 않으려고 /blob/main/ 을 쓴다 */
export function blobUrl(path: string): string {
  return `${GITHUB_URL}/blob/main/${path.replace(/^\/+/, '')}`
}

/** 안내 문구에 쓰는 받기 명령. README·CONTRIBUTING과 같은 내용 */
export const CLONE_COMMANDS = [`git clone ${GITHUB_URL}`, 'cd jibsa'] as const

/** 버전 표기. package.json version과 맞춘다 */
export const APP_VERSION = 'v0.1'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export function sectionHref(base: string, id: string): string {
  return `#${base}?s=${encodeURIComponent(id)}`
}

export function scrollToSection(base: string, id: string, smooth = true): void {
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto', block: 'start' })
  // replaceState는 hashchange를 일으키지 않아 화면이 다시 그려지지 않는다
  history.replaceState(null, '', sectionHref(base, id))
  el.focus({ preventScroll: true })
}

/** <a>의 onClick: 새 탭 열기(⌘/Ctrl 클릭)는 그대로 두고 일반 클릭만 가로챈다 */
export function onSectionClick(base: string, id: string) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    scrollToSection(base, id)
  }
}

function sectionFromHash(): string | null {
  const h = window.location.hash
  return h.includes('?') ? new URLSearchParams(h.slice(h.indexOf('?') + 1)).get('s') : null
}

/** 들어올 때(그리고 같은 페이지에서 꼬리말 링크 등으로 해시가 바뀔 때) ?s= 가 있으면 그 구역으로 */
export function useInitialSection(base: string): void {
  useEffect(() => {
    let raf = 0
    const go = (smooth: boolean) => {
      const id = sectionFromHash()
      if (!id) return false
      // 레이아웃이 잡힌 다음 프레임에 이동
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => scrollToSection(base, id, smooth))
      return true
    }
    if (!go(false)) window.scrollTo(0, 0)
    const onHash = () => void go(true)
    window.addEventListener('hashchange', onHash)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('hashchange', onHash)
    }
  }, [base])
}
