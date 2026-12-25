import type { walkInput } from './viewStore.ts'

type WalkInput = typeof walkInput
type Axis = 'fwd' | 'back' | 'left' | 'right'

const KEY_AXIS: Record<string, Axis> = {
  KeyW: 'fwd',
  ArrowUp: 'fwd',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
}

type KeyLike = Pick<KeyboardEvent, 'code' | 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>

/**
 * 걷기 키 입력을 반영한다. 처리했으면 true (기본 동작 막기용).
 * 누를 때만 입력창·수정키를 거르고, 뗄 때는 항상 풀어 준다 (안 그러면 계속 걸어감).
 */
export function applyWalkKey(input: WalkInput, e: KeyLike, down: boolean, typing: boolean): boolean {
  const axis = KEY_AXIS[e.code]
  if (!down) {
    if (e.key === 'Shift') input.run = false
    if (axis) input[axis] = 0
    return false
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return false
  if (e.key === 'Shift') input.run = true
  if (!axis) return false
  input[axis] = 1
  return true
}
