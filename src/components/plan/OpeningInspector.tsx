import type { Opening, OpeningKind, Room } from '../../types.ts'
import { edge } from '../../lib/util.ts'
import { Button, Field, Select } from '../ui.tsx'
import { CloseButton, NumberField } from './fields.tsx'
import { OPENING_DEFAULTS, OPENING_KIND_LABEL } from './constants.ts'
import { clampOpeningOffset } from './geometry.ts'
import * as act from './actions.ts'

export function OpeningInspector({ opening, room, onClose }: { opening: Opening; room: Room | undefined; onClose: () => void }) {
  const edgeLen = room && opening.edgeIndex < room.points.length ? edge(room.points, opening.edgeIndex).length : opening.width + 10
  const maxWidth = Math.max(30, Math.floor(edgeLen - 10))
  const isWindow = opening.kind === 'window'

  const set = (patch: Partial<Opening>, field: string) => act.updateOpening(opening.id, patch, `open:${opening.id}:${field}`)

  const changeKind = (kind: OpeningKind) => {
    const from = OPENING_DEFAULTS[opening.kind]
    const to = OPENING_DEFAULTS[kind]
    const patch: Partial<Opening> = { kind }
    // 기본값 그대로였던 치수만 새 종류의 기본값으로 바꾼다
    if (opening.height === from.height) patch.height = to.height
    if (opening.sill === from.sill) patch.sill = to.sill
    if (opening.width === from.width) {
      patch.width = Math.min(to.width, maxWidth)
      patch.offset = clampOpeningOffset(opening.offset, patch.width, edgeLen)
    }
    set(patch, 'kind')
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-medium text-ink-3">{room ? `${room.name} · ${opening.edgeIndex + 1}번 벽` : '문·창'}</div>
          <h2 className="truncate text-[17px] font-bold tracking-tight">{OPENING_KIND_LABEL[opening.kind]}</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <Field label="종류">
        <Select value={opening.kind} onChange={(e) => changeKind(e.target.value as OpeningKind)}>
          {(Object.keys(OPENING_KIND_LABEL) as OpeningKind[]).map((k) => (
            <option key={k} value={k}>
              {OPENING_KIND_LABEL[k]}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="폭"
          value={opening.width}
          min={30}
          max={maxWidth}
          hint={`벽 길이 ${Math.round(edgeLen)}cm`}
          onChange={(w) => set({ width: w, offset: clampOpeningOffset(opening.offset, w, edgeLen) }, 'width')}
        />
        <NumberField label="높이" value={opening.height} min={30} max={(room?.ceilingHeight ?? 300) - (isWindow ? opening.sill : 0)} onChange={(h) => set({ height: h }, 'height')} />
        {isWindow ? <NumberField label="창턱 높이" value={opening.sill} min={0} max={250} onChange={(s) => set({ sill: s }, 'sill')} /> : null}
        <NumberField
          label="위치"
          value={Math.round(opening.offset)}
          min={0}
          max={Math.round(edgeLen)}
          hint="벽 시작점에서 중심까지"
          onChange={(o) => set({ offset: clampOpeningOffset(o, opening.width, edgeLen) }, 'offset')}
        />
      </div>

      <p className="text-[12px] leading-relaxed text-ink-3">평면도에서 끌면 벽을 따라 움직여요. 방향키로 5cm씩(Shift는 50cm) 옮길 수 있어요.</p>

      <div className="flex justify-end border-t border-line-soft pt-3">
        <Button size="sm" variant="danger" onClick={() => { act.deleteOpening(opening.id); onClose() }}>
          {isWindow ? '창 삭제' : '문 삭제'}
        </Button>
      </div>
    </div>
  )
}
