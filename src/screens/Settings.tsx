import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../store.ts'
import { formatManwon } from '../lib/util.ts'
import { AI_MODELS, DEFAULT_AI_MODEL } from '../lib/ai.ts'
import { buildBackup, importAllPhotos, parseBackup, pruneOrphanBlobs, type Backup } from '../lib/photos.ts'
import { Badge, Button, Card, Field, Input, PageHeader, Select, cx } from '../components/ui.tsx'

const won = new Intl.NumberFormat('ko-KR')

const PLACES: { name: string; lat: number; lng: number }[] = [
  { name: '서울', lat: 37.5665, lng: 126.978 },
  { name: '부산', lat: 35.1796, lng: 129.0756 },
  { name: '대구', lat: 35.8714, lng: 128.6014 },
  { name: '광주', lat: 35.1595, lng: 126.8526 },
  { name: '대전', lat: 36.3504, lng: 127.3845 },
  { name: '제주', lat: 33.4996, lng: 126.5312 },
]

export default function Settings() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="설정" sub="모든 값은 이 브라우저(IndexedDB)에만 저장돼요." />
      <HomeSection />
      <AiSection />
      <DataSection />
    </div>
  )
}

function Section({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="text-[16px] font-bold tracking-tight">{title}</h2>
      {desc ? <p className="mt-0.5 text-[13px] text-ink-3">{desc}</p> : null}
      <div className="mt-4">{children}</div>
    </Card>
  )
}

// ───── 집 ─────

function HomeSection() {
  const name = useStore((s) => s.home.name)
  const area = useStore((s) => s.home.areaM2)
  const settings = useStore((s) => s.home.settings)
  const { mutate, updateSettings } = useStore.getState()
  const place = PLACES.find((p) => Math.abs(p.lat - settings.lat) < 0.01 && Math.abs(p.lng - settings.lng) < 0.01)

  return (
    <Section title="우리 집" desc="견적·공정표·자동화(일출·일몰)가 이 값을 써요.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="집 이름">
          <Input value={name} maxLength={60} onChange={(e) => mutate((d) => void (d.name = e.target.value))} placeholder="예: 우리집 리모델링" />
        </Field>
        <Field label="전용면적 ㎡" hint={area > 0 ? `약 ${(area / 3.3058).toFixed(1)}평` : '공급면적 말고 전용면적'}>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step={0.1}
            value={area || ''}
            onChange={(e) => mutate((d) => void (d.areaM2 = Math.max(0, Number(e.target.value) || 0)))}
          />
        </Field>
        <Field label="예산 (원, 부가세 포함)" hint={settings.budget ? formatManwon(settings.budget) : '예산을 넣으면 견적 화면에서 남은 돈을 보여줘요'}>
          <Input
            inputMode="numeric"
            value={settings.budget ? won.format(settings.budget) : ''}
            onChange={(e) => updateSettings({ budget: Number(e.target.value.replace(/[^\d]/g, '').slice(0, 13)) || 0 })}
            placeholder="50,000,000"
          />
        </Field>
        <Field label="시공 시작일" hint="공정표 1일차">
          <Input type="date" value={settings.startDate ?? ''} onChange={(e) => updateSettings({ startDate: e.target.value || undefined })} />
        </Field>
      </div>

      <div className="mt-5">
        <p className="text-[12.5px] font-medium text-ink-2">위치 (일출·일몰 계산용)</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {PLACES.map((p) => (
            <Button key={p.name} size="sm" variant={place === p ? 'primary' : 'secondary'} aria-pressed={place === p} onClick={() => updateSettings({ lat: p.lat, lng: p.lng })}>
              {p.name}
            </Button>
          ))}
        </div>
        <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
          <Field label="위도">
            <Input type="number" step={0.0001} min={-90} max={90} value={settings.lat} onChange={(e) => updateSettings({ lat: clampNum(e.target.value, -90, 90, settings.lat) })} />
          </Field>
          <Field label="경도">
            <Input type="number" step={0.0001} min={-180} max={180} value={settings.lng} onChange={(e) => updateSettings({ lng: clampNum(e.target.value, -180, 180, settings.lng) })} />
          </Field>
        </div>
        <p className="mt-1.5 text-[12px] text-ink-3">동네 정도면 충분해요. 정확한 주소는 넣지 마세요.</p>
      </div>
    </Section>
  )
}

function clampNum(raw: string, lo: number, hi: number, fallback: number): number {
  const n = Number(raw)
  if (raw === '' || !Number.isFinite(n)) return fallback
  return Math.min(hi, Math.max(lo, n))
}

// ───── AI ─────

function AiSection() {
  const key = useStore((s) => s.home.settings.anthropicApiKey ?? '')
  const model = useStore((s) => s.home.settings.aiModel)
  const [show, setShow] = useState(false)
  const keyId = useId()
  const known = AI_MODELS.some((m) => m.id === model)
  const looksOff = key && !key.startsWith('sk-ant-')

  return (
    <Section
      title="AI 사진 분석"
      desc="선택 기능이에요. 본인 Anthropic API 키(BYOK)로 사진을 분석해 방 크기·마감 상태·하자·새 자리를 제안받아요."
    >
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
        <div className="flex flex-col gap-1">
          <label htmlFor={keyId} className="text-[12.5px] font-medium text-ink-2">
            Anthropic API 키
          </label>
          <div className="flex gap-1.5">
            <Input
              id={keyId}
              type={show ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={key}
              placeholder="sk-ant-…"
              onChange={(e) => useStore.getState().updateSettings({ anthropicApiKey: e.target.value.trim() || undefined })}
              className="min-w-0 flex-1 font-mono"
            />
            <Button size="md" variant="secondary" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-label={show ? '키 숨기기' : '키 보기'}>
              {show ? '숨기기' : '보기'}
            </Button>
            {key ? (
              <Button size="md" variant="ghost" onClick={() => useStore.getState().updateSettings({ anthropicApiKey: undefined })} aria-label="키 지우기">
                지우기
              </Button>
            ) : null}
          </div>
          {looksOff ? <p className="text-[12px] text-brick">Anthropic 키는 보통 sk-ant- 로 시작해요.</p> : null}
          <ul className="mt-1 space-y-0.5 text-[12px] leading-relaxed text-ink-3">
            <li>
              🔒 <b className="font-semibold text-ink-2">이 브라우저에만 저장됩니다.</b> 백업 파일에도 넣지 않아요.
            </li>
            <li>📤 사진은 “AI로 분석”을 누를 때만, 이 브라우저에서 Anthropic API로 바로 전송돼요. 집사 서버는 없어요.</li>
            <li>
              🔑 키는{' '}
              <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer" className="font-medium text-volt-ink underline">
                console.anthropic.com
              </a>
              에서 만들 수 있어요. 공용 PC라면 쓰고 나서 지워 주세요.
            </li>
          </ul>
        </div>
        <Field label="모델" hint={AI_MODELS.find((m) => m.id === model)?.note ?? '직접 지정한 모델'}>
          <Select value={model} onChange={(e) => useStore.getState().updateSettings({ aiModel: e.target.value })}>
            {AI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
                {m.id === DEFAULT_AI_MODEL ? ' (기본)' : ''}
              </option>
            ))}
            {!known ? <option value={model}>{model}</option> : null}
          </Select>
        </Field>
      </div>
    </Section>
  )
}

// ───── 데이터 ─────

type Confirm = 'demo' | 'empty' | null

function DataSection() {
  const home = useStore((s) => s.home)
  const [exporting, setExporting] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [pending, setPending] = useState<{ backup: Backup; file: string }>()
  const [message, setMessage] = useState<{ tone: 'leaf' | 'brick'; text: string }>()
  const [storageTick, setStorageTick] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  const done = (text: string) => {
    setMessage({ tone: 'leaf', text })
    setStorageTick((n) => n + 1)
  }

  // 집을 바꿔도 키와 모델은 이 브라우저 설정이라 유지한다 (store.replaceHome·loadDemo·resetEmpty가 옮겨 준다)

  const exportBackup = async () => {
    setExporting(true)
    setMessage(undefined)
    try {
      const backup = await buildBackup(useStore.getState().home)
      const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = backupFileName(home.name)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      done(`백업 파일을 저장했어요 (사진 ${Object.keys(backup.photos).length}장, ${(blob.size / 1024 / 1024).toFixed(1)}MB).`)
    } catch (e) {
      setMessage({ tone: 'brick', text: `백업 실패: ${e instanceof Error ? e.message : String(e)}` })
    } finally {
      setExporting(false)
    }
  }

  const readFile = async (file: File | undefined) => {
    if (!file) return
    setMessage(undefined)
    setConfirm(null)
    try {
      const backup = parseBackup(JSON.parse(await file.text()))
      setPending({ backup, file: file.name })
    } catch (e) {
      setPending(undefined)
      setMessage({ tone: 'brick', text: e instanceof SyntaxError ? 'JSON 파일이 아니에요.' : e instanceof Error ? e.message : String(e) })
    }
  }

  const applyImport = async () => {
    if (!pending) return
    try {
      const n = await importAllPhotos(pending.backup.photos)
      useStore.getState().replaceHome(pending.backup.home)
      await pruneOrphanBlobs(useStore.getState().home)
      setPending(undefined)
      done(`‘${pending.backup.home.name}’을(를) 불러왔어요 (사진 ${n}장).`)
    } catch (e) {
      setMessage({ tone: 'brick', text: `불러오기 실패: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  const applyReset = async (kind: 'demo' | 'empty') => {
    if (kind === 'demo') useStore.getState().loadDemo()
    else useStore.getState().resetEmpty()
    setConfirm(null)
    await pruneOrphanBlobs(useStore.getState().home)
    done(kind === 'demo' ? '데모 집을 불러왔어요.' : '빈 집으로 시작해요.')
  }

  return (
    <Section title="데이터" desc="서버가 없어서, 다른 기기로 옮기거나 지키려면 백업 파일을 쓰세요.">
      <div className="grid gap-3 sm:grid-cols-2">
        <ActionRow title="백업 내보내기" desc="집 전체 + 사진을 JSON 파일 하나로. API 키는 빠져요.">
          <Button variant="primary" size="sm" onClick={exportBackup} disabled={exporting}>
            {exporting ? '만드는 중…' : '내보내기'}
          </Button>
        </ActionRow>
        <ActionRow title="백업 불러오기" desc="지금 집을 백업 파일 내용으로 바꿔요.">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void readFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            파일 고르기
          </Button>
        </ActionRow>
        <ActionRow title="데모 집 불러오기" desc="84㎡ 예시 아파트로 둘러보기.">
          <Button size="sm" onClick={() => (setConfirm('demo'), setPending(undefined))}>
            데모
          </Button>
        </ActionRow>
        <ActionRow title="빈 집으로 시작" desc="방·자리·사진을 모두 지워요.">
          <Button size="sm" variant="danger" onClick={() => (setConfirm('empty'), setPending(undefined))}>
            비우기
          </Button>
        </ActionRow>
      </div>

      {pending ? (
        <ConfirmBox
          tone="volt"
          title={`‘${pending.backup.home.name}’ 백업으로 바꿀까요?`}
          confirmLabel="바꾸기"
          onConfirm={applyImport}
          onCancel={() => setPending(undefined)}
        >
          <span className="font-mono text-[12px]">{pending.file}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            <Badge>방 {pending.backup.home.rooms?.length ?? 0}</Badge>
            <Badge>자리 {pending.backup.home.spots?.length ?? 0}</Badge>
            <Badge>사진 {pending.backup.home.photos?.length ?? 0}</Badge>
            <Badge>자동화 {pending.backup.home.automations?.length ?? 0}</Badge>
            {pending.backup.exportedAt ? <Badge>{new Date(pending.backup.exportedAt).toLocaleDateString('ko-KR')} 백업</Badge> : null}
          </span>
          <span className="mt-1 block">지금 집 ‘{home.name}’은(는) 사라져요. 필요하면 먼저 내보내기 하세요.</span>
        </ConfirmBox>
      ) : null}

      {confirm ? (
        <ConfirmBox
          tone="brick"
          title={confirm === 'demo' ? '데모 집으로 바꿀까요?' : '정말 비울까요?'}
          confirmLabel={confirm === 'demo' ? '데모로 바꾸기' : '모두 지우기'}
          onConfirm={() => applyReset(confirm)}
          onCancel={() => setConfirm(null)}
        >
          지금 집 ‘{home.name}’의 방 {home.rooms.length}개, 자리 {home.spots.length}개, 사진 {home.photos.length}장이 지워져요. 되돌릴 수 없어요.
        </ConfirmBox>
      ) : null}

      {message ? (
        <p role="status" className={cx('mt-3 rounded-lg px-3 py-2 text-[13px]', message.tone === 'leaf' ? 'bg-leaf-soft text-leaf' : 'bg-brick-soft text-brick')}>
          {message.text}
        </p>
      ) : null}

      <StorageMeter tick={storageTick} photoCount={home.photos.length} />
    </Section>
  )
}

function ActionRow({ title, desc, children }: { title: string; desc: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-sunken/50 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold">{title}</p>
        <p className="text-[12px] text-ink-3">{desc}</p>
      </div>
      {children}
    </div>
  )
}

function ConfirmBox({
  tone,
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  tone: 'volt' | 'brick'
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <div role="alertdialog" aria-label={title} className={cx('mt-3 rounded-lg p-3.5', tone === 'brick' ? 'bg-brick-soft' : 'bg-volt-soft')}>
      <p className={cx('text-[14px] font-semibold', tone === 'brick' ? 'text-brick' : 'text-volt-ink')}>{title}</p>
      <div className="mt-1 text-[12.5px] text-ink-2">{children}</div>
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          variant={tone === 'brick' ? 'danger' : 'primary'}
          disabled={busy}
          autoFocus
          onClick={async () => {
            setBusy(true)
            try {
              await onConfirm()
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? '처리 중…' : confirmLabel}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          취소
        </Button>
      </div>
    </div>
  )
}

function StorageMeter({ tick, photoCount }: { tick: number; photoCount: number }) {
  const [est, setEst] = useState<{ usage: number; quota: number; persisted?: boolean }>()
  const supported = typeof navigator !== 'undefined' && !!navigator.storage?.estimate

  const refresh = useCallback(async () => {
    if (!supported) return
    const [e, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.().catch(() => undefined)])
    setEst({ usage: e.usage ?? 0, quota: e.quota ?? 0, persisted })
  }, [supported])

  useEffect(() => {
    void refresh()
  }, [refresh, tick, photoCount])

  if (!supported) return null
  const pct = est && est.quota ? Math.min(100, (est.usage / est.quota) * 100) : 0
  return (
    <div className="mt-5 border-t border-line-soft pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold">브라우저 저장 공간</p>
        <p className="font-mono text-[12px] text-ink-3">{est ? `${mb(est.usage)} / ${est.quota ? mb(est.quota) : '?'}` : '계산 중…'}</p>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunken" role="meter" aria-label="저장 공간 사용량" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className={cx('h-full rounded-full', pct > 80 ? 'bg-brick' : 'bg-volt')} style={{ width: `${Math.max(pct, est?.usage ? 1 : 0)}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
        {est?.persisted ? (
          <span>🛡 브라우저가 공간이 부족해도 지우지 않도록 보호 중이에요.</span>
        ) : (
          <>
            <span>공간이 부족하면 브라우저가 데이터를 지울 수 있어요.</span>
            {navigator.storage.persist ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await navigator.storage.persist().catch(() => false)
                  void refresh()
                }}
              >
                보호 요청
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

function mb(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)}GB`
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

/** jibsa-<집 이름>-<YYYY-MM-DD>.json (파일 시스템에서 못 쓰는 글자는 -) */
function backupFileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'home'
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `jibsa-${safe}-${date}.json`
}
