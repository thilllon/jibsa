import type { StateValue } from '../../types.ts'

/**
 * 시간·조명 계산 (순수 함수).
 * 해는 06:00에 동쪽(+x)에서 떠서 정오에 남쪽(+z, 평면 아래쪽) 하늘 높이 오르고 18:30에 서쪽(-x)으로 진다.
 * 위도·계절은 무시한 근사라 "분위기 미리보기"용.
 */

export const SUNRISE = 6 * 60
export const SUNSET = 18 * 60 + 30

export interface SunState {
  /** 해 방향 단위 벡터 (해 쪽을 가리킴) */
  dir: [number, number, number]
  /** 0(밤) ~ 1(한낮) */
  daylight: number
  /** 해 빛깔 */
  color: string
  /** 하늘(배경) 색 */
  sky: string
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function hex(c: [number, number, number]): string {
  return `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`
}

export function sunState(minute: number): SunState {
  const m = ((minute % 1440) + 1440) % 1440
  const t = (m - SUNRISE) / (SUNSET - SUNRISE)
  const a = t * Math.PI
  const maxElev = (58 * Math.PI) / 180
  const up = Math.sin(a) // 낮에만 양수
  const elev = Math.asin(Math.max(-1, Math.min(1, up * Math.sin(maxElev))))
  // 수평 방향: 동(+x) → 남(+z) → 서(-x)
  const hx = Math.cos(a)
  const hz = Math.max(0.15, Math.sin(Math.max(0, Math.min(Math.PI, a)))) * 0.9
  const hl = Math.hypot(hx, hz) || 1
  const ce = Math.cos(elev)
  const dir: [number, number, number] = [(hx / hl) * ce, Math.sin(elev), (hz / hl) * ce]

  // 해가 지평선 아래 6°(시민박명)까지 서서히 어두워진다
  const elevDeg = (elev * 180) / Math.PI
  const daylight = Math.max(0, Math.min(1, (elevDeg + 6) / 26))
  const low = Math.max(0, Math.min(1, 1 - elevDeg / 25)) // 해가 낮을수록 붉게
  const sunColor = mix([255, 250, 240], [255, 170, 110], low)
  const night: [number, number, number] = [18, 24, 38]
  const dusk: [number, number, number] = [214, 150, 120]
  const noon: [number, number, number] = [205, 224, 236]
  const skyDay = mix(noon, dusk, low * 0.8)
  const sky = mix(night, skyDay, daylight)
  return { dir, daylight, color: hex(sunColor), sky: hex(sky) }
}

/** 색온도 K → 대략의 RGB (Tanner Helland 근사) */
export function kelvinToHex(kelvin: number): string {
  const t = Math.max(1000, Math.min(12000, kelvin)) / 100
  let r: number
  let g: number
  let b: number
  if (t <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(t) - 161.1195681661
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
    b = 255
  }
  return hex([r, g, b])
}

/** 시뮬레이터 colorTemp 값: 1000 이상이면 K, 아니면 mired로 본다 */
export function colorTempToKelvin(v: StateValue | undefined, fallback = 3000): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  if (!Number.isFinite(n) || n <= 0) return fallback
  return n >= 1000 ? n : 1_000_000 / n
}

export interface LampInput {
  id: string
  /** m 단위 3D 위치 */
  pos: [number, number, number]
  /** 0~1 */
  level: number
}

/**
 * 실제 점광원으로 켤 조명 고르기: 밝은 것 먼저, 같으면 기준점(카메라 초점)에 가까운 것.
 * 나머지는 발광 재질로만 표시한다 (점광원이 많으면 셰이더가 무거워진다).
 */
export function pickRealLights(lamps: LampInput[], focus: [number, number, number], max = 12): Set<string> {
  const scored = lamps
    .filter((l) => l.level > 0.02)
    .map((l) => {
      const d = Math.hypot(l.pos[0] - focus[0], l.pos[1] - focus[1], l.pos[2] - focus[2])
      return { id: l.id, score: d - l.level * 2 }
    })
    .sort((p, q) => p.score - q.score)
  return new Set(scored.slice(0, max).map((s) => s.id))
}
