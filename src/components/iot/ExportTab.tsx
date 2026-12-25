import { useMemo } from 'react'
import { useStore } from '../../store.ts'
import { exportHomeAssistant } from '../../engine/homeassistant.ts'
import { Button, Card } from '../ui.tsx'
import { CopyButton } from './common.tsx'

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function CodeBlock({ file, text, type, note }: { file: string; text: string; type: string; note: string }) {
  const lines = text.split('\n').length
  return (
    <Card className="flex min-w-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-2">
        <span className="font-mono text-[13px] font-semibold">{file}</span>
        <span className="text-[12px] text-ink-3">
          {note} · {lines}줄
        </span>
        <div className="ml-auto flex gap-1.5">
          <CopyButton text={text} />
          <Button size="sm" onClick={() => download(file, text, type)}>
            내려받기
          </Button>
        </div>
      </div>
      <pre tabIndex={0} aria-label={`${file} 내용`} className="max-h-[420px] overflow-auto bg-ink p-3 font-mono text-[12px] leading-relaxed text-paper">
        <code>{text}</code>
      </pre>
    </Card>
  )
}

export function ExportTab() {
  const home = useStore((s) => s.home)
  const out = useMemo(() => exportHomeAssistant(home), [home])

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4 text-[13px] leading-relaxed text-ink-2">
        <h3 className="mb-1.5 text-[14px] font-bold text-ink">Home Assistant로 옮기기</h3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            <b>devices.md</b> 표를 보며 기기를 HA에 추가하고, 설정 → 기기 및 서비스 → 엔터티에서 엔터티 id를 표에 적힌 이름으로 바꿔요.
          </li>
          <li>
            <code className="rounded bg-sunken px-1">automations.yaml</code>, <code className="rounded bg-sunken px-1">scenes.yaml</code>을 HA 설정 폴더에 넣어요. 기존 파일이 있으면 내용을 뒤에 이어 붙여요.
          </li>
          <li>
            <code className="rounded bg-sunken px-1">person.owner</code>는 자리표시자예요. 실제 사람 엔터티(<code className="rounded bg-sunken px-1">person.이름</code>)로 바꿔요.
          </li>
          <li>개발자 도구 → YAML → "자동화 다시 불러오기"·"장면 다시 불러오기"를 눌러요. Home Assistant 2024.10 이상 문법이에요.</li>
        </ol>
        <p className="mt-2 text-[12px] text-ink-3">파일은 이 브라우저에서 바로 만들어져요. 어디에도 전송되지 않아요.</p>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <CodeBlock file="automations.yaml" text={out.automationsYaml} type="text/yaml" note={`자동화 ${home.automations.length}개`} />
        <CodeBlock file="scenes.yaml" text={out.scenesYaml} type="text/yaml" note={`장면 ${home.scenes.length}개`} />
      </div>
      <CodeBlock file="devices.md" text={out.devicesMarkdown} type="text/markdown" note="기기 표·페어링 메모" />
    </div>
  )
}
