'use client'

import Link from 'next/link'
import { X } from 'lucide-react'
import { summarizeYear } from '@/lib/college-ranking'
import { HOLIDAY_WINDOW_LABELS, type CollegeHoliday } from '@/lib/types'

export function CollegeComparison({ selected, remove }: {
  selected: CollegeHoliday[]
  remove: (name: string) => void
}) {
  const summaries = selected.map(summarizeYear)
  const totals = summaries.map((r) => r.total)
  const complete = totals.every((n): n is number => n !== null)
  return (
    <section className="border-b bg-slate-50/80 px-3 py-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">已选 {selected.length} / 4 所</h2>
        <span className="text-xs text-muted-foreground">{selected.length > 2 && '左右滑动查看 · '}起止日均计入</span>
      </div>
      {selected.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-background">
          <table className="w-full table-fixed text-center text-xs tabular-nums" style={{ minWidth: 62 + 120 * selected.length }}>
            <caption className="sr-only">所选学校当学年寒暑假对比</caption>
            <thead><tr>
              <th className="sticky left-0 w-14 bg-background p-2" scope="col">学校</th>
              {selected.map((row) => (
                <th key={row.id} scope="col" className="border-l p-2">
                  <Link href={`/college-holiday/${row.id}`} className="text-primary hover:underline">{row.university_name}</Link>
                  <button aria-label={`移除${row.university_name}`} onClick={() => remove(row.university_name)} className="ml-1 align-middle text-muted-foreground">
                    <X className="size-3.5" />
                  </button>
                </th>
              ))}
            </tr></thead>
            <tbody>
              {(['winter', 'summer'] as const).map((type) => (
                <tr key={type} className="border-t">
                  <th scope="row" className="sticky left-0 bg-background p-2 font-medium">{HOLIDAY_WINDOW_LABELS[type]}</th>
                  {summaries.map((row, i) => {
                    const period = row[type]
                    return (
                      <td className="border-l p-2" key={selected[i].id}>
                        {period ? <>
                          <strong className="block text-sm">{period.days} 天</strong>
                          <span className="text-[11px] text-muted-foreground">{period.start.slice(5)} 至 {period.end.slice(5)}</span>
                        </> : '待核实'}
                      </td>
                    )
                  })}
                </tr>
              ))}
              <tr className="border-t bg-blue-50 text-blue-900">
                <th className="sticky left-0 bg-blue-50 p-2" scope="row">合计</th>
                {totals.map((n, i) => <td key={selected[i].id} className="border-l p-2 font-semibold">{n === null ? '待核实' : n + ' 天'}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {selected.length < 2
          ? '从下方选择 2 至 4 所学校，跨省搜索也会保留已选学校。'
          : complete
            ? `寒暑假合计最长与最短相差 ${Math.max(...totals) - Math.min(...totals)} 天。`
            : '部分学校缺少完整假期，合计仅显示寒暑假均已核实的学校。'}
      </p>
    </section>
  )
}
