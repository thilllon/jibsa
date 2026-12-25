import { useState, type FormEvent } from 'react'
import type { Id, ProductCategory } from '../../types.ts'
import { CATEGORY_INFO, MOUNT_LABEL } from '../../lib/labels.ts'
import { useStore } from '../../store.ts'
import { polygonCentroid } from '../../lib/util.ts'
import { Button, Field, Input, Select } from '../ui.tsx'
import { Modal } from './Modal.tsx'
import { CategorySelect } from './ProductForm.tsx'
import { defaultPlacement } from './logic.ts'

/** 새 자리: 방 + 카테고리 + 이름 → 방 중심에 놓는다 (위치는 평면도에서 옮긴다) */
export function AddSpotDialog({ defaultRoomId, onClose, onAdded }: { defaultRoomId?: Id; onClose: () => void; onAdded: (id: Id) => void }) {
  const rooms = useStore((s) => s.home.rooms)
  const addSpot = useStore((s) => s.addSpot)
  const [roomId, setRoomId] = useState<Id>(defaultRoomId && rooms.some((r) => r.id === defaultRoomId) ? defaultRoomId : (rooms[0]?.id ?? ''))
  const [category, setCategory] = useState<ProductCategory>('lighting')
  const [name, setName] = useState('')
  const room = rooms.find((r) => r.id === roomId)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!room) return
    const { mount, elevation } = defaultPlacement(category, room.ceilingHeight)
    const id = addSpot({
      roomId: room.id,
      name: name.trim() || CATEGORY_INFO[category].label,
      category,
      position: room.points.length ? polygonCentroid(room.points) : { x: 0, y: 0 },
      rotation: 0,
      elevation,
      mount,
      candidates: [],
      quantity: 1,
      anchors: [],
      status: 'idea',
    })
    onAdded(id)
  }

  return (
    <Modal title="자리 추가" onClose={onClose} size="sm">
      <form onSubmit={submit} className="flex flex-col gap-3 p-4">
        <Field label="방">
          <Select value={roomId} onChange={(e) => setRoomId(e.target.value)} data-autofocus>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="무엇이 들어가나요">
          <CategorySelect value={category} onChange={setCategory} />
        </Field>
        <Field label="이름" hint={`비우면 "${CATEGORY_INFO[category].label}"`}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`예: ${room?.name ?? '거실'} 메인 ${CATEGORY_INFO[category].label}`} />
        </Field>
        <p className="text-[12px] text-ink-3">
          {room ? `${room.name} 가운데에 놓아요. 기본 부착: ${labelOf(category, room.ceilingHeight)}` : '방을 먼저 만들어 주세요.'}
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" type="submit" disabled={!room}>
            추가
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function labelOf(category: ProductCategory, ceiling: number): string {
  const p = defaultPlacement(category, ceiling)
  const m = MOUNT_LABEL[p.mount]
  return p.elevation ? `${m}, 높이 ${p.elevation}cm` : m
}
