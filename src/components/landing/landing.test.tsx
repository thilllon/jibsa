import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Docs from '../../screens/Docs.tsx'
import Landing from '../../screens/Landing.tsx'
import { GITHUB_URL, blobUrl } from './scroll.ts'

/** 랜딩·문서가 에러 없이 그려지고, 해시 라우터를 깨는 앵커가 없는지 확인 */

function hrefs(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])
}

function ids(html: string): Set<string> {
  return new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]))
}

describe('Landing', () => {
  const html = renderToStaticMarkup(<Landing />)

  it('주요 구역과 CTA가 있다', () => {
    for (const id of ['how', 'features', 'privacy', 'opensource', 'faq']) expect(ids(html).has(id)).toBe(true)
    expect(html).toContain('데모 집 열어보기')
    expect(html).toContain('href="#/app"')
    expect(html).toContain('href="#/app/photos"')
    expect(GITHUB_URL).toBe('https://github.com/thilllon/jibsa')
    expect(html).toContain(`href="${GITHUB_URL}"`)
    expect(html).toContain(`href="${blobUrl('LICENSE')}"`)
    expect(html).toContain('git clone https://github.com/thilllon/jibsa')
    expect(html).not.toContain('cd home-interior')
  })

  it('실험 단계와 면책 문구가 보인다', () => {
    expect(html).toContain('v0.1 실험 단계')
    expect(html).toContain('추정치')
    expect(html).toContain('전기공사업 등록 업체')
  })

  it('h1은 하나', () => {
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1)
  })

  it('모든 링크는 해시 라우트(#/...)나 외부 주소', () => {
    for (const h of hrefs(html)) {
      if (h === '#main') continue
      expect(h.startsWith('#/') || h.startsWith('https://') || h.startsWith('/')).toBe(true)
    }
  })

  it('랜딩 안 ?s= 링크는 실제 구역을 가리킨다', () => {
    const all = ids(html)
    for (const h of hrefs(html)) {
      const m = /^#\/\?s=(.+)$/.exec(h)
      if (m) expect(all.has(decodeURIComponent(m[1]))).toBe(true)
    }
  })
})

describe('Docs', () => {
  const html = renderToStaticMarkup(<Docs />)
  const docIds = ids(html)

  it('목차와 문서 안 링크가 모두 실제 절을 가리킨다', () => {
    const targets = hrefs(html)
      .map((h) => /^#\/docs\?s=(.+)$/.exec(h)?.[1])
      .filter((x): x is string => !!x)
    expect(targets.length).toBeGreaterThan(10)
    for (const t of targets) expect(docIds.has(decodeURIComponent(t))).toBe(true)
  })

  it('필수 절이 있다', () => {
    for (const id of ['start', 'photos', 'plan', 'spots', 'iot', 'sim', 'ha', 'budget', 'data', 'ai', 'contribute']) expect(docIds.has(id)).toBe(true)
  })

  it('평면도 단축키를 모두 안내한다', () => {
    for (const k of ['V', 'R', 'P', 'D', 'W', 'S', 'M', 'Delete']) expect(html).toContain(`>${k}</kbd>`)
    expect(html).toMatch(/⌘Z/)
  })
})
