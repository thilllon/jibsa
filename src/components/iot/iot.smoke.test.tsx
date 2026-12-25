import { describe, expect, it, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import type { Home } from '../../types.ts'
import { useStore } from '../../store.ts'
import { useSim } from '../../engine/simStore.ts'
import { devicesOf } from '../../engine/iot.ts'
import { initialWorld } from '../../engine/simulator.ts'
import { basicHome, home as makeHome } from '../../engine/iotFixture.test-util.ts'
import Iot from '../../screens/Iot.tsx'
import { DevicesTab } from './DevicesTab.tsx'
import { NetworkTab } from './NetworkTab.tsx'
import { AutomationsTab } from './AutomationsTab.tsx'
import { ScenesTab } from './ScenesTab.tsx'
import { SimulatorTab } from './SimulatorTab.tsx'
import { ExportTab } from './ExportTab.tsx'
import { AutomationEditor } from './AutomationEditor.tsx'
import { newAutomation } from './drafts.ts'
import { MiniPlan } from './MiniPlan.tsx'

/** 서버 렌더로 각 탭이 예외 없이 그려지는지만 확인 (브라우저 없이 도는 연기 테스트) */

function richHome(): Home {
  return basicHome({
    automations: [
      {
        id: 'a1',
        name: '복도 야간등',
        enabled: true,
        trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
        conditions: [{ type: 'time-range', from: '18:00', to: '06:00' }],
        actions: [{ type: 'set', spotId: 's_light', capability: 'brightness', value: 30 }, { type: 'delay', seconds: 120 }, { type: 'scene', sceneId: 'sc' }],
      },
      { id: 'a2', name: '수동', enabled: false, trigger: { type: 'manual' }, conditions: [], actions: [] },
    ],
    scenes: [{ id: 'sc', name: '영화', states: [{ spotId: 's_living', capability: 'brightness', value: 20 }] }],
  })
}

const noop = () => {}

/** 서버 렌더는 zustand의 초기 상태를 스냅샷으로 읽으므로, 테스트에서는 초기 상태 객체에 현재 값을 덮어쓴다 */
function setHome(home: Home) {
  useStore.setState({ home, ready: true })
  Object.assign(useStore.getInitialState(), { home, ready: true })
}

describe('IoT 화면 렌더', () => {
  beforeEach(() => {
    setHome(richHome())
    const sim = { world: initialWorld(richHome(), 20 * 60), log: [{ minute: 1200, kind: 'trigger' as const, text: '테스트' }] }
    useSim.setState(sim)
    Object.assign(useSim.getInitialState(), sim)
  })

  it('빈 집은 안내를 보여준다', () => {
    setHome(makeHome({}))
    const html = renderToString(<Iot />)
    expect(html).toContain('아직 IoT 기기가 없어요')
  })

  it('기본 화면(기기 탭)', () => {
    const html = renderToString(<Iot />)
    expect(html).toContain('IoT 설계')
    expect(html).toContain('light.hallway_lighting')
  })

  it('모든 탭', () => {
    const h = useStore.getState().home
    const devices = devicesOf(h)
    expect(renderToString(<DevicesTab devices={devices} onOpen={noop} />)).toContain('복도 조명')
    expect(renderToString(<NetworkTab devices={devices} onOpen={noop} />)).toContain('점검 결과')
    expect(renderToString(<AutomationsTab devices={devices} onRun={noop} />)).toContain('복도 모션 센서가 감지하면')
    expect(renderToString(<ScenesTab devices={devices} onApply={noop} />)).toContain('영화')
    expect(renderToString(<SimulatorTab devices={devices} onOpen={noop} />)).toContain('이벤트 기록')
    expect(renderToString(<ExportTab />)).toContain('automations.yaml')
    expect(renderToString(<AutomationEditor initial={h.automations[0]} devices={devices} onSave={noop} onCancel={noop} onSaveAndRun={noop} />)).toContain('트리거')
    expect(renderToString(<AutomationEditor initial={newAutomation(devices)} devices={devices} onSave={noop} onCancel={noop} onSaveAndRun={noop} />)).toContain('새 자동화')
  })

  it('방이 없고 기기만 있어도 평면도가 깨지지 않는다', () => {
    const h = richHome()
    h.rooms = []
    setHome(h)
    const devices = devicesOf(h)
    expect(() => renderToString(<NetworkTab devices={devices} onOpen={noop} />)).not.toThrow()
    expect(() => renderToString(<SimulatorTab devices={devices} onOpen={noop} />)).not.toThrow()
  })

  it('기기를 열 수 있는 평면도는 버튼이 보조기기에 드러나도록 group 역할', () => {
    const h = richHome()
    const devices = devicesOf(h)
    const clickable = renderToString(<MiniPlan rooms={h.rooms} devices={devices} mode="network" onSelect={noop} />)
    expect(clickable).toContain('role="group"')
    expect(clickable).not.toContain('role="img"')
    expect(clickable).toContain('role="button"')
    expect(renderToString(<MiniPlan rooms={h.rooms} devices={devices} mode="network" />)).toContain('role="img"')
  })
})
