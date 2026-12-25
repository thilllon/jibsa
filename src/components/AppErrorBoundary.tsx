import { Component, type ReactNode } from 'react'
import { isChunkLoadError } from '../lib/chunkReload.ts'
import { useStore } from '../store.ts'
import { Button } from './ui.tsx'

interface Props {
  children: ReactNode
  /** 화면 하나만 감쌀 때는 작게, 앱 전체를 감쌀 때는 화면 가득 */
  fullPage?: boolean
}

interface State {
  error: Error | null
  backup?: { tone: 'leaf' | 'brick'; text: string }
  exporting: boolean
}

/**
 * 렌더 중 예외나 청크 로드 실패가 트리 전체를 날려 흰 화면이 되지 않게 막는다.
 * 데이터는 IndexedDB에 그대로 있으니 '다시 시도'·'새로고침'으로 대개 돌아오고, 혹시 몰라 백업도 바로 받을 수 있게 한다.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null, exporting: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('[jibsa] 화면 오류', error)
  }

  private retry = () => this.setState({ error: null, backup: undefined })

  private exportBackup = async () => {
    this.setState({ exporting: true, backup: undefined })
    try {
      const { buildBackup } = await import('../lib/photos.ts')
      const home = useStore.getState().home
      const backup = await buildBackup(home)
      const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = fileName(home.name)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      this.setState({ backup: { tone: 'leaf', text: '백업 파일을 저장했어요.' } })
    } catch (e) {
      this.setState({ backup: { tone: 'brick', text: `백업을 만들지 못했어요: ${e instanceof Error ? e.message : String(e)}` } })
    } finally {
      this.setState({ exporting: false })
    }
  }

  render() {
    const { error, backup, exporting } = this.state
    if (!error) return this.props.children
    const chunk = isChunkLoadError(error)
    // 아직 저장된 집을 불러오기 전이면 내보낼 집이 데모뿐이라 버튼을 숨긴다
    const canExport = useStore.getState().ready

    return (
      <div role="alert" className={this.props.fullPage ? 'grid min-h-dvh place-items-center p-6' : 'py-10'}>
        <div className="mx-auto max-w-md rounded-xl bg-surface p-6 shadow-card">
          <h1 className="text-[17px] font-bold">{chunk ? '새 버전이 나왔어요' : '화면을 그리다 문제가 생겼어요'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            {chunk
              ? '열어 둔 동안 앱이 새로 배포돼서 이 화면을 불러오지 못했어요. 새로고침하면 최신 버전으로 열려요.'
              : '저장된 집은 이 브라우저에 그대로 있어요. 다시 시도하거나 새로고침해 보세요. 계속 같으면 백업을 먼저 받아 두세요.'}
          </p>
          {!chunk ? <p className="mt-3 rounded-lg bg-sunken px-3 py-2 font-mono text-[12px] break-all text-ink-3">{error.message || String(error)}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
              새로고침
            </Button>
            <Button size="sm" onClick={this.retry}>
              다시 시도
            </Button>
            {canExport ? (
              <Button size="sm" onClick={this.exportBackup} disabled={exporting}>
                {exporting ? '만드는 중…' : '백업 내보내기'}
              </Button>
            ) : null}
          </div>
          {backup ? <p className={backup.tone === 'leaf' ? 'mt-3 text-[13px] text-leaf' : 'mt-3 text-[13px] text-brick'}>{backup.text}</p> : null}
        </div>
      </div>
    )
  }
}

/** 설정 화면과 같은 규칙: jibsa-<집 이름>-<YYYY-MM-DD>.json */
function fileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'home'
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `jibsa-${safe}-${date}.json`
}
