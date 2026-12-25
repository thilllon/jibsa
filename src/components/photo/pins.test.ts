import { describe, expect, it } from 'vitest'
import { placePopover } from './pins.ts'

const phone = { w: 375, h: 667 }
const size = { w: 280, h: 270 }

describe('placePopover', () => {
  it('자리가 있으면 점 오른쪽 아래로', () => {
    expect(placePopover({ x: 20, y: 100 }, size, phone)).toEqual({ left: 34, top: 92, maxHeight: 651 })
  })
  it('폰 가운데 점: 어느 쪽으로도 안 들어가면 화면 안으로 밀어 넣는다', () => {
    const p = placePopover({ x: 187, y: 300 }, size, phone)
    expect(p.left).toBeGreaterThanOrEqual(8)
    expect(p.left + size.w).toBeLessThanOrEqual(phone.w - 8)
    expect(p.top + size.h).toBeLessThanOrEqual(phone.h - 8)
  })
  it('오른쪽·아래 가장자리에서는 뒤집는다', () => {
    const p = placePopover({ x: 1000, y: 700 }, size, { w: 1200, h: 800 })
    expect(p.left).toBe(1000 - 14 - 280)
    expect(p.top).toBe(700 + 8 - 270)
  })
  it('화면보다 크면 maxHeight로 자르고 위쪽 여백에 붙인다', () => {
    const p = placePopover({ x: 50, y: 100 }, { w: 280, h: 900 }, phone)
    expect(p.top).toBe(8)
    expect(p.maxHeight).toBe(651)
  })
  it('화면이 popover보다 좁아도 왼쪽 여백 안', () => {
    const p = placePopover({ x: 100, y: 100 }, size, { w: 240, h: 600 })
    expect(p.left).toBe(8)
  })
})
