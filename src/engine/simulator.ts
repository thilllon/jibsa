import type { Action, Automation, Capability, Condition, Home, Id, SimLogEntry, SimPending, SimWorld, StateValue, Trigger } from '../types.ts'
import { deviceLabel, devicesOf, formatValue, inTimeRange } from './iot.ts'
import { sunTimes } from './sun.ts'
import { hhmmToMinute } from '../lib/util.ts'
import { CAPABILITY_LABEL } from '../lib/labels.ts'

/**
 * IoT 시뮬레이터 (순수·결정적). 같은 입력이면 항상 같은 결과.
 * 시간은 분 단위로 흐르고, 자동화의 지연(delay)은 world.pending 대기열로 다음 tick에 이어서 실행한다.
 */

export type SimEvent =
  | { type: 'tick'; minutes: number }
  | { type: 'set'; spotId: Id; capability: Capability; value: StateValue }
  | { type: 'presence'; home: boolean }
  | { type: 'scene'; sceneId: Id }
  | { type: 'manual'; automationId: Id }

export interface SimOptions {
  lat: number
  lng: number
  /** 'YYYY-MM-DD' 일출·일몰 계산용 */
  dateISO: string
}

/** 연쇄 실행 최대 깊이 (A가 B를 켜고 B가 A를 켜는 루프 차단) */
export const MAX_DEPTH = 5
/** 모션 센서 자동 해제 시간 (초) */
export const MOTION_CLEAR_SEC = 120

/** 시각에 따른 실내 조도 대략값 (lx) */
export function daylightLux(minute: number): number {
  const m = ((minute % 1440) + 1440) % 1440
  if (m < 6 * 60 || m > 19 * 60) return 5
  const x = (m - 6 * 60) / (13 * 60) // 06:00~19:00 → 0~1
  return Math.max(5, Math.round((Math.sin(Math.PI * x) * 600) / 10) * 10)
}

/** 기능별 기본 상태 */
export function defaultValue(cap: Capability, minute: number): StateValue | undefined {
  switch (cap) {
    case 'onoff':
    case 'motion':
    case 'occupancy':
    case 'contact':
    case 'leak':
    case 'smoke':
    case 'fan':
    case 'media':
    case 'vacuum':
      return false
    case 'lock':
      return true
    case 'brightness':
      return 100
    case 'colorTemp':
      return 3000
    case 'color':
      return '#ffd9a0'
    case 'cover':
      return 0
    case 'temperature':
      return 22
    case 'humidity':
      return 45
    case 'co2':
      return 600
    case 'pm25':
      return 15
    case 'illuminance':
      return daylightLux(minute)
    case 'thermostat':
      return 23
    case 'power':
      return 0
    case 'button':
    case 'camera':
      return undefined
  }
}

export function initialWorld(home: Home, minute: number): SimWorld {
  const devices: SimWorld['devices'] = {}
  for (const d of devicesOf(home)) {
    const st: Partial<Record<Capability, StateValue>> = {}
    for (const cap of d.iot.capabilities) {
      const v = defaultValue(cap, minute)
      if (v !== undefined) st[cap] = v
    }
    devices[d.spot.id] = st
  }
  return { minute: ((Math.round(minute) % 1440) + 1440) % 1440, home: true, devices, pending: [] }
}

/** 집에 새로 생긴 기기는 기본값으로 채우고 사라진 기기는 지운다 (나머지 상태는 유지) */
export function syncWorld(home: Home, world: SimWorld): SimWorld {
  const fresh = initialWorld(home, world.minute)
  const freshIds = Object.keys(fresh.devices)
  // 바뀐 게 없으면 같은 객체를 돌려줘 구독자(3D)가 다시 그리지 않게 한다
  const unchanged =
    freshIds.length === Object.keys(world.devices).length &&
    freshIds.every((id) => {
      const cur = world.devices[id]
      const keys = Object.keys(fresh.devices[id])
      return !!cur && keys.length === Object.keys(cur).length && keys.every((k) => k in cur)
    })
  if (unchanged) return world
  const devices: SimWorld['devices'] = {}
  for (const [id, st] of Object.entries(fresh.devices)) devices[id] = { ...st, ...pick(world.devices[id], Object.keys(st) as Capability[]) }
  return { ...world, devices }
}

function pick(st: Partial<Record<Capability, StateValue>> | undefined, caps: Capability[]) {
  const out: Partial<Record<Capability, StateValue>> = {}
  if (!st) return out
  for (const c of caps) if (st[c] !== undefined) out[c] = st[c]
  return out
}

// ───── 비교 ─────

function same(a: StateValue | undefined, b: StateValue | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b)
  return String(a) === String(b)
}

function holds(v: StateValue | undefined, op: 'eq' | 'neq' | 'gt' | 'lt', target: StateValue | undefined): boolean {
  if (v === undefined) return false
  switch (op) {
    case 'eq':
      return same(v, target)
    case 'neq':
      return !same(v, target)
    case 'gt':
      return Number(v) > Number(target)
    case 'lt':
      return Number(v) < Number(target)
  }
}

/** 기기 트리거는 "조건이 거짓 → 참으로 바뀌는 순간"에만 발동 (HA state/numeric_state와 같다) */
export function deviceTriggerFires(t: Extract<Trigger, { type: 'device' }>, prev: StateValue | undefined, next: StateValue | undefined, isEvent = false): boolean {
  if (t.op === 'changed') return isEvent || !same(prev, next)
  return holds(next, t.op, t.value) && (isEvent || !holds(prev, t.op, t.value))
}

// ───── 실행 ─────

interface Ctx {
  home: Home
  w: SimWorld
  log: SimLogEntry[]
  opts: SimOptions
}

function emit(ctx: Ctx, kind: SimLogEntry['kind'], text: string, automationId?: Id) {
  ctx.log.push({ minute: ctx.w.minute, kind, text, ...(automationId ? { automationId } : {}) })
}

function checkCondition(ctx: Ctx, c: Condition): boolean {
  switch (c.type) {
    case 'time-range':
      return inTimeRange(ctx.w.minute, c.from, c.to)
    case 'presence':
      return ctx.w.home === c.home
    case 'device':
      return holds(ctx.w.devices[c.spotId]?.[c.capability], c.op, c.value)
  }
}

function runAutomation(ctx: Ctx, a: Automation, depth: number, reason: string, skipConditions = false) {
  if (depth > MAX_DEPTH) {
    emit(ctx, 'skip', `연쇄 실행이 ${MAX_DEPTH}단계를 넘어 '${a.name}'을(를) 건너뛰었어요 (루프 의심)`, a.id)
    return
  }
  if (!skipConditions) {
    const failed = a.conditions.find((c) => !checkCondition(ctx, c))
    if (failed) {
      emit(ctx, 'skip', `'${a.name}' 조건 불충족 — ${reason}`, a.id)
      return
    }
  }
  // HA 내보내기와 같은 mode: restart — 지연이 있는 자동화가 다시 실행되면 기다리던 이전 실행을 취소한다
  if (a.actions.some((x) => x.type === 'delay')) cancelPending(ctx, a.id)
  emit(ctx, 'trigger', `'${a.name}' 실행 — ${reason}`, a.id)
  runActions(ctx, a.actions, depth, a.id)
}

function cancelPending(ctx: Ctx, automationId: Id) {
  const pending = ctx.w.pending ?? []
  const rest = pending.filter((p) => !(p.kind === 'delay' && p.automationId === automationId))
  if (rest.length === pending.length) return
  ctx.w.pending = rest
  emit(ctx, 'action', '다시 실행되어 기다리던 이전 실행을 취소했어요', automationId)
}

function runActions(ctx: Ctx, actions: Action[], depth: number, automationId?: Id) {
  for (let i = 0; i < actions.length; i++) {
    const x = actions[i]
    switch (x.type) {
      case 'set':
        if (!ctx.w.devices[x.spotId]) {
          emit(ctx, 'skip', `없는 기기라 건너뜀: ${CAPABILITY_LABEL[x.capability]}`, automationId)
          break
        }
        setDevice(ctx, x.spotId, x.capability, x.value, depth, automationId)
        break
      case 'scene':
        applyScene(ctx, x.sceneId, depth, automationId)
        break
      case 'notify':
        emit(ctx, 'notify', `📱 ${x.message}`, automationId)
        break
      case 'delay': {
        const rest = actions.slice(i + 1)
        if (rest.length) {
          ctx.w.pending = [...(ctx.w.pending ?? []), { kind: 'delay', remainingSec: x.seconds, actions: rest, automationId, depth }]
          emit(ctx, 'action', `${formatDelay(x.seconds)} 뒤 이어서 실행`, automationId)
        }
        return
      }
    }
  }
}

function formatDelay(sec: number): string {
  return sec >= 60 && sec % 60 === 0 ? `${sec / 60}분` : `${sec}초`
}

function applyScene(ctx: Ctx, sceneId: Id, depth: number, automationId?: Id) {
  const sc = ctx.home.scenes.find((s) => s.id === sceneId)
  if (!sc) {
    emit(ctx, 'skip', '없는 장면이라 건너뜀', automationId)
    return
  }
  emit(ctx, 'action', `장면 '${sc.name}' 적용`, automationId)
  for (const s of sc.states) if (ctx.w.devices[s.spotId]) setDevice(ctx, s.spotId, s.capability, s.value, depth, automationId)
}

/** 기기 상태 바꾸기 + 그 변화로 발동하는 자동화 연쇄 실행 */
function setDevice(ctx: Ctx, spotId: Id, cap: Capability, value: StateValue, depth: number, automationId?: Id) {
  const st = (ctx.w.devices[spotId] ??= {})
  const prev = st[cap]
  const isEvent = cap === 'button'
  // 움직임이 다시 감지되면 값이 같아도 자동 해제 타이머는 새로 시작한다
  if (cap === 'motion') resetMotionClear(ctx, spotId, value === true)
  if (!isEvent && same(prev, value)) return
  if (!isEvent) st[cap] = value
  emit(ctx, automationId ? 'action' : 'event', `${deviceLabel(ctx.home, spotId)}: ${CAPABILITY_LABEL[cap]} ${isEvent ? String(value) : formatValue(cap, value)}`, automationId)

  // 조명: 밝기를 올리면 켜지고, 0이면 꺼진다
  if (cap === 'brightness' && 'onoff' in st) {
    const on = Number(value) > 0
    if (st.onoff !== on) setDevice(ctx, spotId, 'onoff', on, depth, automationId)
  }

  for (const a of ctx.home.automations) {
    const t = a.trigger
    if (!a.enabled || t.type !== 'device' || t.spotId !== spotId || t.capability !== cap) continue
    if (deviceTriggerFires(t, prev, value, isEvent)) runAutomation(ctx, a, depth + 1, `${deviceLabel(ctx.home, spotId)} ${CAPABILITY_LABEL[cap]} 변화`)
  }
}

function resetMotionClear(ctx: Ctx, spotId: Id, active: boolean) {
  const rest = (ctx.w.pending ?? []).filter((p) => !(p.kind === 'auto-clear' && p.actions.some((a) => a.type === 'set' && a.spotId === spotId)))
  if (active) rest.push({ kind: 'auto-clear', remainingSec: MOTION_CLEAR_SEC, actions: [{ type: 'set', spotId, capability: 'motion', value: false }], depth: 0 })
  ctx.w.pending = rest
}

function sunTargets(opts: SimOptions): { sunrise: number; sunset: number } {
  const s = sunTimes(opts.lat, opts.lng, opts.dateISO)
  return { sunrise: Math.round(s.sunriseMin), sunset: Math.round(s.sunsetMin) }
}

const wrap = (m: number) => ((m % 1440) + 1440) % 1440

/** 한 분 흐르게 하기: 대기열 처리 → 시각·해 트리거 → 조도 갱신 */
function advanceMinute(ctx: Ctx, sun: { sunrise: number; sunset: number }) {
  ctx.w.minute = wrap(ctx.w.minute + 1)
  const m = ctx.w.minute

  const pending = ctx.w.pending ?? []
  const due: SimPending[] = []
  const keep: SimPending[] = []
  for (const p of pending) {
    const left = p.remainingSec - 60
    if (left <= 0) due.push(p)
    else keep.push({ ...p, remainingSec: left })
  }
  ctx.w.pending = keep
  for (const p of due) {
    if (p.kind === 'auto-clear') {
      for (const a of p.actions) if (a.type === 'set') setDevice(ctx, a.spotId, a.capability, a.value, 0)
    } else {
      const a = ctx.home.automations.find((x) => x.id === p.automationId)
      emit(ctx, 'action', `'${a?.name ?? '자동화'}' 대기 끝 — 이어서 실행`, p.automationId)
      runActions(ctx, p.actions, p.depth, p.automationId)
    }
  }

  for (const a of ctx.home.automations) {
    if (!a.enabled) continue
    const t = a.trigger
    if (t.type === 'time' && hhmmToMinute(t.at) === m) runAutomation(ctx, a, 1, `${t.at} 정각`)
    if (t.type === 'sun' && wrap(sun[t.event] + t.offsetMin) === m) runAutomation(ctx, a, 1, t.event === 'sunrise' ? '일출 시각' : '일몰 시각')
  }

  if (m % 15 === 0) {
    const lux = daylightLux(m)
    for (const [spotId, st] of Object.entries(ctx.w.devices)) if ('illuminance' in st) setDevice(ctx, spotId, 'illuminance', lux, 0)
  }
}

function cloneWorld(w: SimWorld): SimWorld {
  return structuredClone({ ...w, pending: w.pending ?? [] })
}

/** 이벤트 하나 적용 → 새 세계 + 로그. 입력 world는 건드리지 않는다 */
export function step(home: Home, world: SimWorld, event: SimEvent, opts: SimOptions): { world: SimWorld; log: SimLogEntry[] } {
  const ctx: Ctx = { home, w: cloneWorld(world), log: [], opts }
  switch (event.type) {
    case 'tick': {
      const sun = sunTargets(opts)
      const n = Math.max(0, Math.floor(event.minutes))
      for (let i = 0; i < n; i++) advanceMinute(ctx, sun)
      break
    }
    case 'set':
      setDevice(ctx, event.spotId, event.capability, event.value, 0)
      break
    case 'presence': {
      if (ctx.w.home === event.home) break
      ctx.w.home = event.home
      emit(ctx, 'event', event.home ? '🏠 귀가' : '🚪 외출')
      for (const a of home.automations) {
        if (a.enabled && a.trigger.type === 'presence' && a.trigger.home === event.home) runAutomation(ctx, a, 1, event.home ? '귀가' : '외출')
      }
      break
    }
    case 'scene':
      applyScene(ctx, event.sceneId, 0)
      break
    case 'manual': {
      const a = home.automations.find((x) => x.id === event.automationId)
      if (!a) emit(ctx, 'skip', '없는 자동화예요')
      // HA의 "동작 실행"처럼 수동 실행은 조건을 건너뛴다
      else runAutomation(ctx, a, 1, '수동 실행', true)
      break
    }
  }
  return { world: ctx.w, log: ctx.log }
}
