import type { ReactNode } from 'react'
import { retrySave, useStore } from '../store.ts'
import { href } from '../lib/router.ts'
import { Button } from './ui.tsx'

/**
 * 저장이 안 되고 있거나, 저장된 집을 못 읽어 새로 시작했을 때 화면 위에 띄우는 배너.
 * 문제가 없으면 아무것도 그리지 않는다. AppShell 맨 위(헤더 아래, 화면 내용 위)에 한 번만 둔다.
 */
export function SaveStatusBanner() {
  const persist = useStore((s) => s.persist)
  const dismissRecovery = useStore((s) => s.dismissRecovery)

  const backupLink = (
    <a href={href('/app/settings')} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[13px] font-medium underline underline-offset-2 hover:bg-surface/60">
      백업 내보내기
    </a>
  )

  let problem: { title: string; body: string; actions: ReactNode } | undefined
  if (persist.status === 'disabled') {
    problem = {
      title: '저장된 집을 불러오지 못했어요',
      body: '기존 기록을 덮어쓰지 않으려고 이번에는 바꾼 내용을 저장하지 않아요. 새로고침해 보고, 그래도 안 되면 지금 작업을 백업으로 내보내 두세요.',
      actions: (
        <>
          <Button size="sm" variant="danger" onClick={() => window.location.reload()}>
            새로고침
          </Button>
          {backupLink}
        </>
      ),
    }
  } else if (persist.status === 'error') {
    problem = {
      title: persist.quota ? '저장 공간이 부족해서 저장하지 못했어요' : '바꾼 내용을 저장하지 못했어요',
      body: persist.quota
        ? '이대로 닫으면 마지막 변경이 사라질 수 있어요. 백업을 내보낸 뒤 안 쓰는 사진을 지우고 다시 저장해 주세요.'
        : '이대로 닫으면 마지막 변경이 사라질 수 있어요. 다시 저장해 보고, 계속 실패하면 백업을 내보내 두세요.',
      actions: (
        <>
          <Button size="sm" variant="danger" onClick={retrySave}>
            다시 저장
          </Button>
          {backupLink}
        </>
      ),
    }
  }

  const recovered = persist.recoveredBackupKey

  if (!problem && !recovered) return null
  return (
    <div className="flex flex-col gap-2">
      {problem ? (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-brick-soft px-3 py-2.5 text-brick">
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold">{problem.title}</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed">{problem.body}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">{problem.actions}</div>
        </div>
      ) : null}
      {recovered ? (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-oak-soft px-3 py-2.5 text-oak-ink">
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold">저장된 집을 이 버전이 읽지 못해서 데모 집으로 시작했어요</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed">
              원본(형식 {persist.recoveredVersion ?? '?'})은 지우지 않고 이 브라우저의 <code className="font-mono">{recovered}</code>에 그대로 남겨 뒀어요. 다른 탭에서 더 새 버전의 집사를 열었다면 새로고침해 최신 버전으로 열어 보세요.
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={dismissRecovery}>
            닫기
          </Button>
        </div>
      ) : null}
    </div>
  )
}
