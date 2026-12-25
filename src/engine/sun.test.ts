import { describe, expect, it } from 'vitest'
import { sunTimes } from './sun.ts'

const SEOUL = { lat: 37.5665, lng: 126.978 }
const hm = (h: number, m: number) => h * 60 + m

describe('sunTimes', () => {
  it('서울 하지', () => {
    const s = sunTimes(SEOUL.lat, SEOUL.lng, '2026-06-21')
    expect(Math.abs(s.sunriseMin - hm(5, 11))).toBeLessThanOrEqual(5)
    expect(Math.abs(s.sunsetMin - hm(19, 57))).toBeLessThanOrEqual(5)
  })

  it('서울 동지', () => {
    const s = sunTimes(SEOUL.lat, SEOUL.lng, '2026-12-21')
    expect(Math.abs(s.sunriseMin - hm(7, 43))).toBeLessThanOrEqual(5)
    expect(Math.abs(s.sunsetMin - hm(17, 17))).toBeLessThanOrEqual(5)
  })

  it('시간대 오프셋을 반영한다', () => {
    const kst = sunTimes(SEOUL.lat, SEOUL.lng, '2026-03-20')
    const utc = sunTimes(SEOUL.lat, SEOUL.lng, '2026-03-20', 0)
    expect(Math.abs(kst.sunriseMin - utc.sunriseMin - 540)).toBeLessThan(1)
  })

  it('극지방 백야·극야', () => {
    expect(sunTimes(78, 15, '2026-06-21').polar).toBe('day')
    expect(sunTimes(78, 15, '2026-12-21').polar).toBe('night')
  })
})
