import { useEffect, useMemo } from 'react'
import type { SimLogEntry } from '../../types.ts'
import { useStore } from '../../store.ts'
import { useSim, type SimSpeed } from '../../engine/simStore.ts'
import { sunTimes } from '../../engine/sun.ts'
import type { DeviceInfo } from '../../engine/iot.ts'
import { href } from '../../lib/router.ts'
import { minuteToHHMM } from '../../lib/util.ts'
import { Button, Card, Input, Segmented, cx } from '../ui.tsx'
import { MiniPlan } from './MiniPlan.tsx'
import { DeviceControls } from './DeviceControls.tsx'

const SPEEDS: { value: `${SimSpeed}`; label: string }[] = [
  { value: '1', label: '1분/초' },
  { value: '10', label: '10분/초' },
  { value: '60', label: '1시간/초' },
]

const LOG_STYLE: Record<SimLogEntry['kind'], string> = {
  event: 'text-ink-2',
  trigger: 'text-volt-ink font-semibold',
  action: 'text-ink',
  notify: 'text-oak-ink font-semibold',
  skip: 'text-ink-3',
}

const LOG_LABEL: Record<SimLogEntry['kind'], string> = { event: '이벤트', trigger: '실행', action: '동작', notify: '알림', skip: '건너뜀' }

export function SimulatorTab({ devices, onOpen }: { devices: DeviceInfo[]; onOpen: (id: string) => void }) {
  const rooms = useStore((s) => s.home.rooms)
  const scenes = useStore((s) => s.home.scenes)
  const automations = useStore((s) => s.home.automations)
  const settings = useStore((s) => s.home.settings)
  const { world, log, playing, speed, date, dispatch, reset, sync, play, pause, setSpeed, setDate, setWorld, clearLog } = useSim()

  // 화면을 열 때 기기 목록을 집과 맞춘다
  useEffect(() => {
    sync()
  }, [sync, devices])

  const sun = useMemo(() => sunTimes(settings.lat, settings.lng, date), [settings.lat, settings.lng, date])
  const recent = useMemo(() => [...log].reverse(), [log])
  const manualAutos = automations.filter((a) => a.trigger.type === 'manual')

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-2">
            <Button variant={playing ? 'secondary' : 'primary'} onClick={playing ? pause : play} aria-label={playing ? '일시정지' : '재생'} className="w-20">
              {playing ? '❚❚ 정지' : '▶ 재생'}
            </Button>
            <output className="text-[28px] font-bold tabular-nums tracking-tight" aria-live="off">
              {minuteToHHMM(world.minute)}
            </output>
          </div>
          <Segmented value={String(speed) as `${SimSpeed}`} options={SPEEDS} onChange={(v) => setSpeed(Number(v) as SimSpeed)} />
          <Segmented
            value={world.home ? 'home' : 'away'}
            options={[
              { value: 'home', label: '🏠 집에 있음' },
              { value: 'away', label: '🚪 외출' },
            ]}
            onChange={(v) => dispatch({ type: 'presence', home: v === 'home' })}
          />
          <label className="flex items-center gap-2 text-[12.5px] text-ink-3">
            날짜
            <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-8" />
          </label>
          <span className="text-[12.5px] text-ink-3">
            일출 {minuteToHHMM(sun.sunriseMin)} · 일몰 {minuteToHHMM(sun.sunsetMin)}
          </span>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => reset(world.minute)}>
            초기화
          </Button>
        </div>
        <label className="flex items-center gap-3">
          <span className="sr-only">시각</span>
          <span className="text-[11.5px] text-ink-3">00:00</span>
          <input
            type="range"
            min={0}
            max={1439}
            step={5}
            aria-label="시뮬레이션 시각"
            aria-valuetext={minuteToHHMM(world.minute)}
            value={world.minute}
            onChange={(e) => setWorld({ ...world, minute: Number(e.target.value) })}
            className="min-w-0 flex-1 accent-[var(--color-volt)]"
          />
          <span className="text-[11.5px] text-ink-3">24:00</span>
        </label>
        <p className="text-[12px] text-ink-3">
          슬라이더는 시각만 옮겨요. 재생하면 시간이 흐르면서 시각·일출·일몰 자동화와 대기 중인 동작이 실행돼요. 같은 상태가{' '}
          <a className="underline" href={href('/app/3d')}>
            3D 화면
          </a>
          에도 실시간으로 보여요.
        </p>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="p-3">
            <MiniPlan rooms={rooms} devices={devices} mode="sim" world={world} onSelect={onOpen} />
          </Card>
          <DeviceControls devices={devices} states={world.devices} send={dispatch} />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          {scenes.length || manualAutos.length ? (
            <Card className="p-3">
              <h4 className="mb-2 text-[13px] font-bold text-ink-2">장면 · 직접 실행</h4>
              <div className="flex flex-wrap gap-1.5">
                {scenes.map((s) => (
                  <Button key={s.id} size="sm" onClick={() => dispatch({ type: 'scene', sceneId: s.id })}>
                    {s.icon ? <span aria-hidden>{s.icon}</span> : null}
                    {s.name}
                  </Button>
                ))}
                {manualAutos.map((a) => (
                  <Button key={a.id} size="sm" variant="volt" onClick={() => dispatch({ type: 'manual', automationId: a.id })}>
                    ▶ {a.name}
                  </Button>
                ))}
              </div>
            </Card>
          ) : null}

          <Card className="flex min-h-64 flex-col p-3 xl:max-h-[calc(100dvh-220px)]">
            <div className="mb-2 flex items-center gap-2">
              <h4 className="flex-1 text-[13px] font-bold text-ink-2">이벤트 기록</h4>
              <span className="text-[12px] text-ink-3">{log.length}건</span>
              <Button size="sm" variant="ghost" onClick={clearLog} disabled={!log.length}>
                지우기
              </Button>
            </div>
            {recent.length ? (
              <ol className="-mx-1 flex-1 overflow-y-auto">
                {recent.map((l, i) => (
                  <li key={log.length - i} className="flex gap-2 rounded px-1 py-1 text-[12.5px] leading-snug odd:bg-paper/60">
                    <span className="shrink-0 font-mono text-[11.5px] text-ink-3 tabular-nums">{minuteToHHMM(l.minute)}</span>
                    <span className="sr-only">{LOG_LABEL[l.kind]}</span>
                    <span className={cx('min-w-0 break-words', LOG_STYLE[l.kind])}>{l.text}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-6 text-center text-[12.5px] text-ink-3">기기를 조작하거나 재생을 누르면 여기에 기록돼요.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
