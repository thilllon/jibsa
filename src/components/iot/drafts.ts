import type { Action, Automation, Capability, Condition, StateValue, Trigger } from '../../types.ts'
import { uid } from '../../lib/util.ts'
import { valueKind, type DeviceInfo } from '../../engine/iot.ts'
import { defaultValue } from '../../engine/simulator.ts'

/** 자동화·장면 편집기의 기본값 만들기 */

/** 동작·장면에서 바꿀 수 있는 기능 (센서 값은 제외) */
export const CONTROLLABLE: Capability[] = ['onoff', 'brightness', 'colorTemp', 'color', 'cover', 'lock', 'thermostat', 'fan', 'media', 'vacuum']

export function controllableCaps(d: DeviceInfo): Capability[] {
  return d.iot.capabilities.filter((c) => CONTROLLABLE.includes(c))
}

/** 트리거로 쓸 수 있는 기능 (영상 스트림 제외) */
export function triggerCaps(d: DeviceInfo): Capability[] {
  return d.iot.capabilities.filter((c) => c !== 'camera')
}

/** 기능의 첫 기본값: 켜기·감지 같은 "참" 쪽 */
export function initialValue(cap: Capability): StateValue {
  const k = valueKind(cap)
  if (k === 'bool') return true
  if (k === 'event') return 'single'
  if (cap === 'brightness') return 50
  if (cap === 'cover') return 100
  return defaultValue(cap, 12 * 60) ?? 0
}

export function defaultTrigger(type: Trigger['type'], devices: DeviceInfo[]): Trigger {
  switch (type) {
    case 'device': {
      const d = devices.find((x) => x.iot.capabilities.includes('motion')) ?? devices.find((x) => triggerCaps(x).length)
      const cap = d ? (d.iot.capabilities.includes('motion') ? 'motion' : triggerCaps(d)[0]) : 'motion'
      return { type: 'device', spotId: d?.spot.id ?? '', capability: cap, op: valueKind(cap) === 'event' ? 'changed' : 'eq', value: initialValue(cap) }
    }
    case 'time':
      return { type: 'time', at: '07:00' }
    case 'sun':
      return { type: 'sun', event: 'sunset', offsetMin: 0 }
    case 'presence':
      return { type: 'presence', home: false }
    case 'manual':
      return { type: 'manual' }
  }
}

export function defaultCondition(type: Condition['type'], devices: DeviceInfo[]): Condition {
  switch (type) {
    case 'time-range':
      return { type: 'time-range', from: '18:00', to: '06:00' }
    case 'presence':
      return { type: 'presence', home: true }
    case 'device': {
      const d = devices.find((x) => triggerCaps(x).length)
      const cap = d ? triggerCaps(d)[0] : 'onoff'
      return { type: 'device', spotId: d?.spot.id ?? '', capability: cap, op: 'eq', value: initialValue(cap) }
    }
  }
}

export function defaultAction(type: Action['type'], devices: DeviceInfo[], sceneId?: string): Action {
  switch (type) {
    case 'set': {
      const d = devices.find((x) => controllableCaps(x).length)
      const cap = d ? controllableCaps(d)[0] : 'onoff'
      return { type: 'set', spotId: d?.spot.id ?? '', capability: cap, value: initialValue(cap) }
    }
    case 'scene':
      return { type: 'scene', sceneId: sceneId ?? '' }
    case 'notify':
      return { type: 'notify', message: '' }
    case 'delay':
      return { type: 'delay', seconds: 120 }
  }
}

export function newAutomation(devices: DeviceInfo[]): Automation {
  const hasMotion = devices.some((d) => d.iot.capabilities.includes('motion'))
  return {
    id: uid('auto'),
    name: '새 자동화',
    enabled: true,
    trigger: defaultTrigger(hasMotion ? 'device' : 'time', devices),
    conditions: [],
    actions: devices.some((d) => controllableCaps(d).length) ? [defaultAction('set', devices)] : [defaultAction('notify', devices)],
  }
}

/** 배열 안에서 i번째를 d만큼 옮긴 새 배열 */
export function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= arr.length) return arr
  const out = arr.slice()
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}
