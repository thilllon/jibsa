/**
 * 일출·일몰 시각 (NOAA 태양 계산 근사식).
 * 결과는 현지 시각 기준 하루 중 분. 한국은 tzOffsetMinutes = 540 (UTC+9).
 */

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export interface SunTimes {
  sunriseMin: number
  sunsetMin: number
  /** 남중 시각 */
  noonMin: number
  /** 백야·극야처럼 해가 안 뜨거나 안 지는 날 */
  polar?: 'day' | 'night'
}

/** 'YYYY-MM-DD' → 율리우스일 (그날 현지 정오 기준) */
function julianDay(dateISO: string, tzOffsetMinutes: number): number {
  const [y, m, d] = dateISO.split('-').map(Number)
  const utcMs = Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0) - tzOffsetMinutes * 60_000
  return utcMs / 86_400_000 + 2440587.5
}

export function sunTimes(lat: number, lng: number, dateISO: string, tzOffsetMinutes = 540): SunTimes {
  const jd = julianDay(dateISO, tzOffsetMinutes)
  const t = (jd - 2451545) / 36525

  const L0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t)
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
  const C =
    Math.sin(rad(M)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * t) +
    Math.sin(rad(3 * M)) * 0.000289
  const trueLong = L0 + C
  const omega = 125.04 - 1934.136 * t
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega))
  const obliqMean = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
  const obliq = obliqMean + 0.00256 * Math.cos(rad(omega))
  const decl = deg(Math.asin(Math.sin(rad(obliq)) * Math.sin(rad(appLong))))

  const yv = Math.tan(rad(obliq / 2)) ** 2
  const eqTime =
    4 *
    deg(
      yv * Math.sin(2 * rad(L0)) -
        2 * e * Math.sin(rad(M)) +
        4 * e * yv * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) -
        0.5 * yv * yv * Math.sin(4 * rad(L0)) -
        1.25 * e * e * Math.sin(2 * rad(M)),
    )

  // 90.833° = 대기 굴절 + 태양 반지름 보정
  const cosHa = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(rad(decl))) - Math.tan(rad(lat)) * Math.tan(rad(decl))
  const noonMin = 720 - 4 * lng - eqTime + tzOffsetMinutes

  if (cosHa > 1) return { sunriseMin: noonMin, sunsetMin: noonMin, noonMin, polar: 'night' }
  if (cosHa < -1) return { sunriseMin: 0, sunsetMin: 1439, noonMin, polar: 'day' }

  const ha = deg(Math.acos(cosHa))
  return { sunriseMin: noonMin - ha * 4, sunsetMin: noonMin + ha * 4, noonMin }
}

/** 오늘 날짜 'YYYY-MM-DD' (현지) */
export function todayISO(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
