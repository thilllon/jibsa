import { useCallback, useMemo, useState } from 'react'
import type { Id } from '../types.ts'
import { useStore } from '../store.ts'
import { navigate, useQuery } from '../lib/router.ts'
import { checkNetwork } from '../engine/iot.ts'
import { useSim } from '../engine/simStore.ts'
import { PageHeader, Segmented } from '../components/ui.tsx'
import { NoDevices, SpotDrawer, useDevices } from '../components/iot/common.tsx'
import { DevicesTab } from '../components/iot/DevicesTab.tsx'
import { NetworkTab } from '../components/iot/NetworkTab.tsx'
import { AutomationsTab } from '../components/iot/AutomationsTab.tsx'
import { ScenesTab } from '../components/iot/ScenesTab.tsx'
import { SimulatorTab } from '../components/iot/SimulatorTab.tsx'
import { ExportTab } from '../components/iot/ExportTab.tsx'

type Tab = 'devices' | 'network' | 'automations' | 'scenes' | 'sim' | 'export'
const TABS: Tab[] = ['devices', 'network', 'automations', 'scenes', 'sim', 'export']

export default function Iot() {
  const query = useQuery()
  const raw = query.get('tab') as Tab | null
  const tab: Tab = raw && TABS.includes(raw) ? raw : 'devices'
  const setTab = useCallback((t: Tab) => navigate(t === 'devices' ? '/app/iot' : `/app/iot?tab=${t}`), [])

  const home = useStore((s) => s.home)
  const devices = useDevices()
  const playing = useSim((s) => s.playing)
  const [openSpot, setOpenSpot] = useState<Id | undefined>()
  const closeSpot = useCallback(() => setOpenSpot(undefined), [])

  const issues = useMemo(() => checkNetwork(home, devices), [home, devices])
  const errorCount = issues.filter((i) => i.level === 'error').length
  const warnCount = issues.filter((i) => i.level === 'warn').length

  const options: { value: Tab; label: React.ReactNode }[] = [
    { value: 'devices', label: `기기 ${devices.length}` },
    {
      value: 'network',
      label: (
        <span className="inline-flex items-center gap-1">
          네트워크 점검
          {errorCount + warnCount ? (
            <span className={errorCount ? 'rounded bg-brick px-1 text-[11px] text-white' : 'rounded bg-oak px-1 text-[11px] text-ink'}>{errorCount + warnCount}</span>
          ) : null}
        </span>
      ),
    },
    { value: 'automations', label: `자동화 ${home.automations.length}` },
    { value: 'scenes', label: `장면 ${home.scenes.length}` },
    { value: 'sim', label: playing ? '시뮬레이터 ▶' : '시뮬레이터' },
    { value: 'export', label: 'HA 내보내기' },
  ]

  return (
    <div className="flex flex-col">
      <PageHeader title="IoT 설계" sub="기기·통신망 점검, 자동화와 장면, 하루 시뮬레이션, Home Assistant 내보내기" />
      {devices.length === 0 ? (
        <NoDevices />
      ) : (
        <>
          <div className="-mx-4 mb-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <Segmented value={tab} options={options} onChange={setTab} className="min-w-max" />
          </div>
          {tab === 'devices' ? <DevicesTab devices={devices} onOpen={setOpenSpot} /> : null}
          {tab === 'network' ? <NetworkTab devices={devices} onOpen={setOpenSpot} /> : null}
          {tab === 'automations' ? <AutomationsTab devices={devices} onRun={() => setTab('sim')} /> : null}
          {tab === 'scenes' ? <ScenesTab devices={devices} onApply={() => setTab('sim')} /> : null}
          {tab === 'sim' ? <SimulatorTab devices={devices} onOpen={setOpenSpot} /> : null}
          {tab === 'export' ? <ExportTab /> : null}
        </>
      )}
      <SpotDrawer spotId={openSpot} onClose={closeSpot} />
    </div>
  )
}
