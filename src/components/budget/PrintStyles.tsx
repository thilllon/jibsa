/**
 * 인쇄용 스타일. 사이드 내비와 .no-print 요소를 숨기고 종이 색을 흰색으로.
 * styles.css는 공용이라 화면 안에서 <style>로 넣는다(이 화면이 떠 있을 때만 적용).
 */
export function PrintStyles() {
  return (
    <style>{`
@media print {
  @page { size: A4; margin: 12mm; }
  html, body { background: #fff !important; }
  aside, .no-print { display: none !important; }
  main { max-width: none !important; padding: 0 !important; }
  .print-flat { box-shadow: none !important; border: 1px solid #ddd; }
  .print-break-avoid { break-inside: avoid; }
  .print-overflow-visible { overflow: visible !important; max-height: none !important; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
}
`}</style>
  )
}
