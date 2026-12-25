/** 오른쪽 아래 확대·축소·맞춤 */
export function ZoomControls({ k, onZoom, onFit }: { k: number; onZoom: (factor: number) => void; onFit: () => void }) {
  const btn = 'grid size-9 place-items-center text-[16px] text-ink-2 hover:bg-sunken'
  return (
    <div className="flex items-center overflow-hidden rounded-lg bg-surface shadow-card">
      <button type="button" className={btn} aria-label="축소" title="축소 (-)" onClick={() => onZoom(1 / 1.35)}>
        −
      </button>
      <span className="w-12 text-center font-mono text-[11.5px] text-ink-3" aria-live="off" title="1m가 화면에서 차지하는 픽셀">
        {Math.round(k * 100)}px/m
      </span>
      <button type="button" className={btn} aria-label="확대" title="확대 (+)" onClick={() => onZoom(1.35)}>
        +
      </button>
      <button type="button" className="h-9 border-l border-line-soft px-2.5 text-[12.5px] font-medium text-ink-2 hover:bg-sunken" title="전체 보기 (F)" onClick={onFit}>
        맞춤
      </button>
    </div>
  )
}
