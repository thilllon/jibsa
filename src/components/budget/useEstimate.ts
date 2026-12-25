import { useMemo } from 'react'
import { useStore } from '../../store.ts'
import { bomTotals, buildBom, undecidedSpots } from '../../engine/bom.ts'
import { buildSchedule, scheduleSpan } from '../../engine/schedule.ts'

/** 견적·공정 계산을 화면들이 같이 쓰도록 묶은 훅. home이 바뀔 때만 다시 계산한다 */
export function useEstimate() {
  const home = useStore((s) => s.home)
  return useMemo(() => {
    const bom = buildBom(home)
    const totals = bomTotals(bom, home)
    const undecided = undecidedSpots(home)
    const tasks = buildSchedule(home, { bom })
    return { home, bom, totals, undecided, tasks, span: scheduleSpan(tasks) }
  }, [home])
}
