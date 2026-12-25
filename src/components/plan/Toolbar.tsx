import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../store.ts'
import { cx } from '../ui.tsx'
import { LAYER_LABEL, TOOLS, type LayerKey, type Layers, type Tool } from './constants.ts'
import { redo, undo, usePlanHistory } from './history.ts'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const MOD = isMac ? '⌘' : 'Ctrl+'

export function Toolbar({
  tool,
  setTool,
  layers,
  setLayers,
  onAfterHistory,
}: {
  tool: Tool
  setTool: (t: Tool) => void
  layers: Layers
  setLayers: (l: Layers) => void
  onAfterHistory: () => void
}) {
  const generation = useStore((s) => s.homeGeneration)
  const canUndo = usePlanHistory((h) => h.generation === generation && h.past.length > 0)
  const canRedo = usePlanHistory((h) => h.generation === generation && h.future.length > 0)

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div role="toolbar" aria-label="그리기 도구" className="flex max-w-full overflow-x-auto rounded-lg bg-surface p-0.5 shadow-card">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tool === t.id}
            aria-label={`${t.label} (${t.key})`}
            title={`${t.label} (${t.key}) — ${t.hint}`}
            onClick={() => setTool(t.id)}
            className={cx(
              'flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium transition-colors',
              tool === t.id ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-sunken',
            )}
          >
            <span aria-hidden className="w-4 text-center text-[14px] leading-none">
              {t.icon}
            </span>
            <span className="hidden lg:inline">{t.label}</span>
          </button>
        ))}
      </div>

      <div className="flex rounded-lg bg-surface p-0.5 shadow-card">
        <button
          type="button"
          aria-label="되돌리기"
          title={`되돌리기 (${MOD}Z)`}
          disabled={!canUndo}
          onClick={() => {
            undo()
            onAfterHistory()
          }}
          className="grid size-8 place-items-center rounded-md text-[15px] text-ink-2 hover:bg-sunken disabled:opacity-35"
        >
          ↶
        </button>
        <button
          type="button"
          aria-label="다시 하기"
          title={`다시 하기 (${isMac ? '⇧⌘Z' : 'Ctrl+Y'})`}
          disabled={!canRedo}
          onClick={() => {
            redo()
            onAfterHistory()
          }}
          className="grid size-8 place-items-center rounded-md text-[15px] text-ink-2 hover:bg-sunken disabled:opacity-35"
        >
          ↷
        </button>
      </div>

      <LayerMenu layers={layers} setLayers={setLayers} />
    </div>
  )
}

function LayerMenu({ layers, setLayers }: { layers: Layers; setLayers: (l: Layers) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const hidden = (Object.keys(layers) as LayerKey[]).filter((k) => !layers[k]).length

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-1.5 rounded-lg bg-surface px-2.5 text-[13px] font-medium text-ink-2 shadow-card hover:bg-sunken"
      >
        <span aria-hidden>◫</span>
        레이어
        {hidden ? <span className="rounded bg-oak-soft px-1 text-[11px] text-oak-ink">{hidden}개 숨김</span> : null}
      </button>
      {open ? (
        <div className="absolute top-full left-0 z-30 mt-1 w-48 rounded-xl bg-surface p-1.5 shadow-pop">
          {(Object.keys(LAYER_LABEL) as LayerKey[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-sunken">
              <input type="checkbox" checked={layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} className="accent-[var(--color-volt)]" />
              {LAYER_LABEL[k]}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}
