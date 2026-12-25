import { describe, expect, it } from 'vitest'
import { applyWalkKey } from './walkKeys.ts'

const fresh = () => ({ fwd: 0, back: 0, left: 0, right: 0, run: false })
const key = (code: string, over: Partial<{ key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) => ({
  code,
  key: over.key ?? code,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...over,
})

describe('applyWalkKey', () => {
  it('누르면 걷고 떼면 멈춘다', () => {
    const w = fresh()
    expect(applyWalkKey(w, key('KeyW'), true, false)).toBe(true)
    expect(w.fwd).toBe(1)
    applyWalkKey(w, key('KeyW'), false, false)
    expect(w.fwd).toBe(0)
  })

  it('수정키를 누른 채 떼도 멈춘다', () => {
    const w = fresh()
    applyWalkKey(w, key('KeyW'), true, false)
    applyWalkKey(w, key('KeyW', { ctrlKey: true }), false, false)
    expect(w.fwd).toBe(0)
    applyWalkKey(w, key('ArrowLeft'), true, false)
    applyWalkKey(w, key('ArrowLeft', { altKey: true, metaKey: true }), false, false)
    expect(w.left).toBe(0)
  })

  it('입력창에서 떼도 멈춘다', () => {
    const w = fresh()
    applyWalkKey(w, key('KeyD'), true, false)
    applyWalkKey(w, key('KeyD'), false, true)
    expect(w.right).toBe(0)
  })

  it('수정키·입력창이면 누름을 무시한다', () => {
    const w = fresh()
    expect(applyWalkKey(w, key('KeyW', { metaKey: true }), true, false)).toBe(false)
    expect(applyWalkKey(w, key('KeyW'), true, true)).toBe(false)
    expect(w.fwd).toBe(0)
  })

  it('Shift는 달리기', () => {
    const w = fresh()
    applyWalkKey(w, key('ShiftLeft', { key: 'Shift' }), true, false)
    expect(w.run).toBe(true)
    applyWalkKey(w, key('ShiftLeft', { key: 'Shift', ctrlKey: true }), false, false)
    expect(w.run).toBe(false)
  })
})
