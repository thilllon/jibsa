import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { AppErrorBoundary } from './AppErrorBoundary.tsx'
import { useStore } from '../store.ts'

// 서버 렌더에서는 에러 경계가 동작하지 않으므로, 오류 상태를 직접 넣고 대체 화면만 그려 본다
function fallback(error: Error, ready: boolean): string {
  useStore.setState({ ready })
  const b = new AppErrorBoundary({ children: null })
  b.state = { ...b.state, ...AppErrorBoundary.getDerivedStateFromError(error) }
  return renderToString(<>{b.render()}</>)
}

describe('AppErrorBoundary', () => {
  it('배포 후 청크 404는 새 버전 안내를 보여 준다', () => {
    const html = fallback(new TypeError('Failed to fetch dynamically imported module: /assets/Plan-OLD.js'), true)
    expect(html).toContain('새 버전이 나왔어요')
    expect(html).toContain('새로고침')
    expect(html).toContain('백업 내보내기')
  })

  it('렌더 오류는 메시지와 다시 시도를 보여 주고, 불러오기 전에는 백업 버튼을 숨긴다', () => {
    const html = fallback(new Error('boom'), false)
    expect(html).toContain('화면을 그리다 문제가 생겼어요')
    expect(html).toContain('boom')
    expect(html).toContain('다시 시도')
    expect(html).not.toContain('백업 내보내기')
  })
})
