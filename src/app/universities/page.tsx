import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'csv-parse/sync'
import type { Metadata } from 'next'
import Link from 'next/link'

import calendarData from '../../../data/college-calendars.json'
import { Button } from '@/components/ui/button'
import { matchesUniversity } from '@/lib/university-search'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

export const metadata: Metadata = { title: '全国高校名录与校历' }

type University = {
  school_code: string
  university_name: string
  province: string
  city: string
  institution_type: string
  level: string
}

let cachedDirectory: University[] | undefined

async function loadDirectory(): Promise<University[]> {
  if (cachedDirectory) return cachedDirectory
  const file = await readFile(join(process.cwd(), 'public/data/universities-2026.csv'), 'utf8')
  const directory: University[] = parse(file, { columns: true, bom: true, skip_empty_lines: true })
  cachedDirectory = directory
  return directory
}

const calendars = new Map(calendarData.calendars.map((record) => [record.school_code, record]))
const pageSize = 30
type Query = Record<string, string | string[] | undefined>

export default async function UniversitiesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [params, directory] = await Promise.all([searchParams, loadDirectory()])
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 60) : ''
  const province = typeof params.province === 'string' ? params.province : ''
  const coverage = typeof params.coverage === 'string' ? params.coverage : ''
  const provinces = [...new Set(directory.map((u) => u.province))]
  const results = directory.filter((u) => {
    if (province && u.province !== province) return false
    if (query && !matchesUniversity(u.university_name, query) && !u.school_code.includes(query)) return false
    if (coverage === 'collected') return calendars.has(u.school_code)
    if (coverage === 'pending') return !calendars.has(u.school_code)
    return true
  })
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize))
  const requested = typeof params.page === 'string' ? Number(params.page) : 1
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(totalPages, requested)) : 1
  const slice = results.slice((page - 1) * pageSize, page * pageSize)
  function pageLink(next: number) {
    return '/universities?' + new URLSearchParams({ q: query, province, coverage, page: String(next) })
  }

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-8">
      <Link href="/college-holiday" className="text-sm text-primary underline">返回放假地图</Link>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">全国高校名录与校历</h1>
        <p className="text-sm text-muted-foreground">
          教育部截至 2026 年 6 月 17 日的名录共 {directory.length.toLocaleString('zh-CN')} 所，涵盖内地 31 个省级行政区。
          本页收录 {calendars.size} 所学校的 2026–2027 学年假期。
        </p>
      </header>
      <form action="/universities" className="flex flex-wrap items-end gap-2">
        <label className="min-w-44 flex-1 text-sm">校名、简称、拼音或标识码
          <Input name="q" defaultValue={query} type="search" maxLength={60} placeholder="如川大、scdx" />
        </label>
        <label className="text-sm">名录所属省份
          <Select name="province" defaultValue={province}>
            <option value="">全部省份</option>
            {provinces.map((p) => <option key={p}>{p}</option>)}
          </Select>
        </label>
        <label className="text-sm">校历收录状态
          <Select name="coverage" defaultValue={coverage}>
            <option value="">全部学校</option>
            <option value="collected">已收录校历</option>
            <option value="pending">校历待收录</option>
          </Select>
        </label>
        <Button type="submit">查询</Button>
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span>找到 {results.length.toLocaleString('zh-CN')} 所学校</span>
        <a className="text-primary underline" href="/data/universities-2026.csv" download>下载完整名录（CSV）</a>
      </div>
      {slice.length ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">高校名录与 2027 年寒暑假起止日期</caption>
            <thead className="bg-muted"><tr>
              {['高校 / 标识码', '地区', '办学类别', '2027 年寒暑假'].map((title) => (
                <th key={title} scope="col" className="px-3 py-2">{title}</th>
              ))}
            </tr></thead>
            <tbody>{slice.map((u) => {
              const record = calendars.get(u.school_code)
              return (
                <tr key={u.school_code} className="border-t align-top">
                  <th scope="row" className="min-w-36 px-3 py-2 font-medium">
                    {record ? (
                      <Link className="text-primary hover:underline" href={`/college-holiday/calendar-${u.school_code}-${record.academic_year}`}>
                        {u.university_name}
                      </Link>
                    ) : u.university_name}
                    <span className="block font-mono text-xs text-muted-foreground">{u.school_code}</span>
                  </th>
                  <td className="px-3 py-2">{u.province}{u.city && u.city !== u.province ? ' · ' + u.city : ''}</td>
                  <td className="px-3 py-2">{u.level || u.institution_type}</td>
                  <td className="min-w-44 px-3 py-2">
                    {record ? <>
                      <div>寒假　{record.winter_start?.slice(5)} 至 {record.winter_end?.slice(5)}</div>
                      <div>暑假　{record.summer_start && record.summer_end ? record.summer_start.slice(5) + ' 至 ' + record.summer_end.slice(5) : '起止待核实'}</div>
                      <a href={record.source_url} className="text-xs text-primary underline">{record.source_type} · 查看来源</a>
                      <details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">适用范围及说明</summary><p>{record.note}</p></details>
                    </> : <span className="text-muted-foreground">校历待收录</span>}
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      ) : <p className="rounded-md border p-4 text-sm">没有匹配的学校。可输入部分校名或清除省份筛选。</p>}
      {totalPages > 1 && (
        <nav aria-label="名录分页" className="flex items-center gap-4 text-sm">
          {page > 1 && <Link href={pageLink(page - 1)} className="text-primary underline">上一页</Link>}
          <span>第 {page} / {totalPages} 页</span>
          {page < totalPages && <Link href={pageLink(page + 1)} className="text-primary underline">下一页</Link>}
        </nav>
      )}
    </main>
  )
}
