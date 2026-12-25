import { Component, type ReactNode } from 'react'

/** WebGL을 못 쓰거나 3D 렌더 중 오류가 나면 화면 전체가 죽지 않게 막는다 */
export class ThreeErrorBoundary extends Component<{ children: ReactNode; fallback: (error: Error, retry: () => void) => ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.warn('[jibsa] 3D 보기 오류', error)
  }

  render() {
    if (this.state.error) return this.props.fallback(this.state.error, () => this.setState({ error: null }))
    return this.props.children
  }
}

/** 브라우저가 WebGL을 지원하는가 (Canvas를 만들기 전에 확인) */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
