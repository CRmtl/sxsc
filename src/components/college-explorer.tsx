'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChartNoAxesColumn, Check, Columns2, Loader2, MapPin, Plus, Search, Star, X } from 'lucide-react'
import { useCalendarData, type CalendarData } from '@/hooks/use-map-data'
import { rankModes, rankSchools, type RankMode } from '@/lib/college-ranking'
import { matchesUniversity } from '@/lib/university-search'
import { HolidayTimeline } from '@/components/holiday-timeline'
import { CollegeComparison } from '@/components/college-comparison'
import { cn } from '@/lib/utils'

import { LayerSwitcher } from '@/components/layer-switcher'
import { TimeSlider } from '@/components/time-slider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import type { MapFocusRequest } from '@/components/map/map-effects'
import type { VisibleLayers } from '@/components/map/leaflet-map'
import { COLLEGE_STATUSES, COLLEGE_STATUS_COLORS } from '@/lib/college-status'
import { useTimeTravel } from '@/hooks/use-time-travel'
import { PROVINCE_NAMES } from '@/lib/china-area'
import { haversineKm } from '@/lib/geo'
import {
  seasonOn,
  groupByUniversity,
  holidayOn,
  toDateKey,
  type CollegeGroup,
} from '@/lib/holidays'
import { DEFAULT_TILE_PROVIDER_ID } from '@/lib/tileProviders'
import {
  COLLEGE_STATUS_LABELS,
  HOLIDAY_WINDOW_LABELS,
  type HolidayWindowType,
  type CollegeStatus,
} from '@/lib/types'

const LeafletMap = dynamic(() => import('@/components/map/leaflet-map'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-muted">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        正在加载地图…
      </div>
    </div>
  ),
})

interface CollegeExplorerProps {
  initial: CalendarData
  dataMode: 'mock' | 'supabase'
}

const NEARBY_RADIUS_KM = 150
const FAVORITES = 'sxsc:favorite-universities'
const views = [
  { key: 'map', label: '地图', Icon: MapPin },
  { key: 'rank', label: '假期榜', Icon: ChartNoAxesColumn },
  { key: 'compare', label: '学校对比', Icon: Columns2 },
] as const

export function CollegeExplorer({ initial, dataMode }: CollegeExplorerProps) {
  const time = useTimeTravel()
  const { holidays, festivals, calendarsAvailable, loading, retry } = useCalendarData(initial, dataMode === 'supabase')
  const [view, setView] = useState<(typeof views)[number]['key']>('map')
  const [mode, setMode] = useState<RankMode>('longest')
  const [selected, setSelected] = useState<string[]>([])
  const [favorites, setFavorites] = useState<string[]>([])
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [temporary, setTemporary] = useState(false)
  const mapRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(FAVORITES) ?? '[]')
      if (Array.isArray(saved)) setFavorites(saved.filter((name) => typeof name === 'string'))
    } catch {
      setTemporary(true)
    }
  }, [])

  function favorite(name: string) {
    const next = favorites.includes(name) ? favorites.filter((n) => n !== name) : [...favorites, name]
    setFavorites(next)
    try {
      localStorage.setItem(FAVORITES, JSON.stringify(next))
    } catch {
      setTemporary(true)
    }
  }

  function toggleSelection(name: string) {
    setSelected((names) => {
      if (names.includes(name)) return names.filter((n) => n !== name)
      return names.length < 4 ? [...names, name] : names
    })
  }

  const [province, setProvince] = useState('')
  const [keyword, setKeyword] = useState('')
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [focus, setFocus] = useState<MapFocusRequest | null>(null)
  const [visitor, setVisitor] = useState<[number, number] | null>(null)
  const [locating, setLocating] = useState(false)
  const [nearbyOnly, setNearbyOnly] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)

  const [layers, setLayers] = useState<VisibleLayers>({
    schools: false,
    heat: false,
    terminator: true,
    colleges: true,
  })
  const [showTwilight, setShowTwilight] = useState(true)
  const [tileProviderId, setTileProviderId] = useState(DEFAULT_TILE_PROVIDER_ID)

  const dateKey = time.effectiveDate ? toDateKey(time.effectiveDate) : ''
  const festival = holidayOn(festivals, dateKey)
  const years = useMemo(() => [...new Set(holidays.map((row) => row.academic_year))].sort().reverse(), [holidays])
  const { academicYear, type: season } = dateKey
    ? seasonOn(dateKey)
    : { academicYear: years[0], type: 'winter' as const }
  const yearEnd = Number(academicYear?.slice(-4))
  const start = season === 'winter' ? `${yearEnd - 1}-09-15` : `${yearEnd}-03-15`
  const end = season === 'winter' ? `${yearEnd}-03-14` : `${yearEnd}-09-14`
  function changeSeason(year: string, type: HolidayWindowType) {
    time.setOffsetHours(0)
    time.setManualDate(year.slice(-4) + (type === 'winter' ? '-01-01' : '-07-01'))
  }

  const allGroups = useMemo(
    () => dateKey ? groupByUniversity(holidays, dateKey) : [],
    [holidays, dateKey],
  )
  const records = useMemo(() => holidays.filter((h) =>
    h.academic_year === academicYear && !h.id.startsWith('mock-calendar-'),
  ), [holidays, academicYear])
  useEffect(() => {
    setSelected((names) => names.filter((name) => records.some((row) => row.university_name === name)))
  }, [records])
  const selectedRows = selected.flatMap((name) => records.filter((row) => row.university_name === name))

  const groups = useMemo(() => {
    let list = allGroups
    if (province) list = list.filter((g) => g.province === province)
    const kw = keyword.trim().toLowerCase()
    if (kw) list = list.filter((g) => matchesUniversity(g.university_name, kw))
    if (favoritesOnly) list = list.filter((g) => favorites.includes(g.university_name))
    if (nearbyOnly && visitor) {
      list = list
        .filter((g) => haversineKm(visitor[0], visitor[1], g.lat, g.lng) <= NEARBY_RADIUS_KM)
        .sort(
          (a, b) =>
            haversineKm(visitor[0], visitor[1], a.lat, a.lng) -
            haversineKm(visitor[0], visitor[1], b.lat, b.lng),
        )
    }
    return list
  }, [allGroups, province, keyword, nearbyOnly, visitor, favoritesOnly, favorites])

  const counts = useMemo(() => {
    const c: Record<CollegeStatus, number> = { before: 0, during: 0, after: 0, unknown: 0 }
    for (const g of groups) c[g.status]++
    return c
  }, [groups])

  const matchedRecords = useMemo(() => {
    const names = new Set(groups.map((g) => g.key))
    return records.filter((r) => names.has(r.university_name))
  }, [groups, records])
  const ranked = useMemo(() => rankSchools(matchedRecords, season, mode), [matchedRecords, season, mode])
  const longest = Math.max(1, ...ranked.map((r) => r.period.days))
  const ordered = useMemo(() => {
    const priority = { during: 0, before: 1, after: 2, unknown: 3 }
    return [...groups].sort((a, b) =>
      priority[a.status] - priority[b.status] ||
      (a.status === 'before' ? a.daysToStart - b.daysToStart : a.daysToEnd - b.daysToEnd),
    )
  }, [groups])
  const known = groups.length - counts.unknown
  const percentage = known ? Math.round(100 * counts.during / known) : null

  function pickGroup(g: CollegeGroup) {
    setActiveKey(g.key)
    setLayers((current) => ({ ...current, colleges: true }))
    setFocus({ lat: g.lat, lng: g.lng, zoom: 12, key: Date.now() })
    if (window.innerWidth < 1024) mapRef.current?.scrollIntoView({ block: 'center' })
  }

  const handleLocate = useCallback(() => {
    setLocateError(null)
    if (!('geolocation' in navigator)) {
      setLocateError('当前浏览器不支持定位。')
      return
    }
    if (!window.isSecureContext) {
      setLocateError('定位需要 HTTPS 或 localhost 环境。')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setVisitor([pos.coords.latitude, pos.coords.longitude])
        setNearbyOnly(true)
        setLocating(false)
        setFocus({ lat: pos.coords.latitude, lng: pos.coords.longitude, zoom: 8, key: Date.now() })
      },
      () => {
        setLocating(false)
        setLocateError('定位失败或被拒绝，已显示全国视图。')
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  }, [])

  const empty = view === 'rank' ? !ranked.length : view === 'compare' ? !matchedRecords.length : !groups.length
  const yearOptions = years.includes(academicYear) ? years : [academicYear, ...years]
  const searchLink = '/universities?' + new URLSearchParams({ q: keyword.trim(), province })
  const filters = (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input id="college-search-keyword" name="keyword" value={keyword} type="search"
          onChange={(e) => setKeyword(e.target.value)} maxLength={60}
          placeholder="校名、简称或拼音" aria-label="大学名称" className="pl-8" />
      </div>
      <Select id="college-search-province" name="province" aria-label="省份"
        value={province} onChange={(e) => setProvince(e.target.value)} className="w-28">
        <option value="">全部省份</option>
        {PROVINCE_NAMES.map((p) => <option key={p}>{p}</option>)}
      </Select>
      <Button size="icon" variant={favoritesOnly ? 'default' : 'outline'}
        aria-pressed={favoritesOnly} aria-label="只看收藏" title="只看收藏"
        onClick={() => setFavoritesOnly(!favoritesOnly)}>
        <Star fill={favoritesOnly ? 'currentColor' : 'none'} />
      </Button>
    </div>
  )

  return (
    <div className="mx-auto max-w-[1800px] p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 min-[370px]:gap-3">
          <h1 className="text-lg font-bold tracking-tight min-[370px]:text-xl">大学放假</h1>
          <Select aria-label="校历学年" className="h-8 pl-1.5 pr-6 text-xs min-[370px]:pl-3 min-[370px]:pr-8" value={academicYear}
            onChange={(e) => changeSeason(e.target.value, season)}>
            {yearOptions.map((year) => <option key={year} value={year}>{year} 学年</option>)}
          </Select>
          <div className="flex rounded-lg bg-muted p-1">
            {(['winter', 'summer'] as const).map((type) => (
              <button key={type} aria-pressed={season === type} onClick={() => changeSeason(academicYear, type)}
                className={cn('rounded-md px-2 py-1 text-xs font-medium min-[370px]:px-2.5', season === type && 'bg-white text-primary shadow-sm')}>
                {HOLIDAY_WINDOW_LABELS[type]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span role="status" className="text-muted-foreground">
            {dataMode === 'mock' ? '含历史演示数据' : calendarsAvailable ? '已同步在线校历' :
              loading ? '公开校历已加载，正在同步…' : `在线同步暂不可用 · 已显示 ${holidays.length} 条公开校历`}
          </span>
          {!loading && !calendarsAvailable && <button className="whitespace-nowrap text-primary" onClick={retry}>重试</button>}
          <a className="whitespace-nowrap text-primary" href="/lite">轻量版校历</a>
          <Link className="whitespace-nowrap font-medium text-primary" href="/submit?type=college">上传/修改校历</Link>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(370px,30%)_minmax(0,1fr)]">
        <aside className="contents lg:flex lg:h-[max(600px,73vh)] lg:min-h-0 lg:flex-col lg:overflow-hidden lg:rounded-xl lg:border lg:bg-background">
          <div className="order-1 space-y-3 lg:order-none lg:border-b lg:p-3">
            <div className="flex gap-1 rounded-lg bg-muted p-1">
              {views.map(({ key, Icon, label }) => (
                <button key={key} aria-pressed={view === key} onClick={() => setView(key)}
                  className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium text-muted-foreground',
                    view === key && 'bg-white text-primary shadow-sm')}>
                  <Icon className="size-4" />{label}
                </button>
              ))}
            </div>
            {filters}
            {nearbyOnly && (
              <button className="flex items-center gap-1 text-xs text-primary" onClick={() => setNearbyOnly(false)}>
                仅看附近 {NEARBY_RADIUS_KM} 公里 <X className="size-3" />
              </button>
            )}
            {temporary && <p className="text-xs text-muted-foreground">当前浏览器仅能临时保存收藏。</p>}
          </div>

          <div className="order-3 min-w-0 overflow-hidden rounded-xl border lg:order-none lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:rounded-none lg:border-0">
            {view === 'compare' && <CollegeComparison selected={selectedRows} remove={toggleSelection} />}
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5 text-xs text-muted-foreground">
              {view === 'rank' ? <>
                <span>本季 {ranked.length} 所参榜 · {matchedRecords.length - ranked.length} 所日期待核实</span>
                <Select aria-label="排名方式" value={mode} onChange={(e) => setMode(e.target.value as RankMode)} className="h-8 text-xs">
                  {Object.entries(rankModes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                </Select>
              </> : <>
                <span>{view === 'map' ? `地图结果 · ${dateKey ? groups.length : records.length} 所` : `可选学校 · ${matchedRecords.length} 所`}</span>
                <Link href={searchLink} className="text-primary">查全国名录 ↗</Link>
              </>}
            </div>
            <div className="max-h-[60vh] overflow-y-auto lg:max-h-none lg:flex-1">
              {!dateKey && records.map((row) => (
                <a key={row.id} href={`/college-holiday/${row.id}`} className="block border-b px-3 py-3 text-sm">
                  <strong>{row.university_name}</strong>
                  <span className="ml-2 text-xs text-muted-foreground">{row.city}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {row.academic_year} 学年 · {row.winter_start && row.winter_end
                      ? `寒假 ${row.winter_start.slice(5)} 至 ${row.winter_end.slice(5)}` : '寒假待核实'}
                  </span>
                </a>
              ))}
              {dateKey && empty && (
                <div className="space-y-2 px-4 py-8 text-center text-sm text-muted-foreground">
                  <p>{view === 'rank' && matchedRecords.length ? '这些学校的当季日期待核实。' :
                    favoritesOnly && !favorites.length ? '点击校名旁的星标即可收藏。' : '当前筛选下没有可用校历。'}</p>
                  <button className="text-primary" onClick={() => {
                    setKeyword(''); setProvince(''); setNearbyOnly(false); setFavoritesOnly(false)
                  }}>清除筛选</button>
                  <span className="mx-2">·</span>
                  <Link href={searchLink} className="text-primary">搜索全国高校名录</Link>
                </div>
              )}
              {view === 'map' && ordered.map((g) => {
                const saved = favorites.includes(g.key)
                return (
                  <div key={g.key} className={cn('flex items-center gap-2 border-b px-3 py-3 last:border-0 hover:bg-slate-50', activeKey === g.key && 'bg-blue-50')}>
                    <button className="min-w-0 flex-1 text-left" onClick={() => pickGroup(g)} title="在地图上定位">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: COLLEGE_STATUS_COLORS[g.status] }} />
                        {g.university_name}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {g.city} · {g.window ? `${g.window.start.slice(5)} 至 ${g.window.end.slice(5)} · ${g.window.days} 天` : '当季日期待核实'}
                      </span>
                    </button>
                    <div className="text-right text-xs">
                      <div className="font-semibold tabular-nums">
                        {g.status === 'before' ? `${g.daysToStart} 天后放假` :
                          g.status === 'during' ? `含今天还剩 ${g.daysToEnd + 1} 天` : COLLEGE_STATUS_LABELS[g.status]}
                      </div>
                      <Link className="mt-1 inline-block text-primary" href={`/college-holiday/${g.current.id}`}>{g.current.academic_year} 校历</Link>
                    </div>
                    <button className="p-1.5" aria-label={`收藏${g.key}`} aria-pressed={saved} onClick={() => favorite(g.key)}>
                      <Star className={cn('size-4', saved ? 'fill-amber-400 text-amber-500' : 'text-slate-400')} />
                    </button>
                  </div>
                )
              })}
              {view === 'rank' && ranked.map(({ school, rank, period }) => (
                <Link key={school.id} href={`/college-holiday/${school.id}`} className="flex items-center gap-3 border-b px-3 py-3 last:border-0 hover:bg-accent">
                  <span className={cn('w-6 text-center font-mono text-sm font-semibold', rank <= 3 ? 'text-blue-700' : 'text-slate-500')}>{rank}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{school.university_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{period.start.slice(5)} 至 {period.end.slice(5)}</p>
                    <div className="mt-1.5 h-1 rounded-full bg-muted">
                      <div className="h-full rounded-full bg-blue-500" style={{ width: `${100 * period.days / longest}%` }} />
                    </div>
                  </div>
                  <strong className="text-sm tabular-nums">{period.days} 天</strong>
                </Link>
              ))}
              {view === 'compare' && matchedRecords.map((row) => {
                const included = selected.includes(row.university_name)
                return (
                  <button key={row.id} onClick={() => toggleSelection(row.university_name)}
                    aria-pressed={included} disabled={!included && selectedRows.length >= 4}
                    className="flex w-full items-center justify-between gap-2 border-b px-3 py-3 text-left text-sm last:border-0 hover:bg-accent disabled:opacity-50">
                    <span>{row.university_name} <span className="text-xs text-muted-foreground">{row.city}</span></span>
                    {included ? <Check className="size-4 text-primary" /> : <Plus className="size-4 text-muted-foreground" />}
                  </button>
                )
              })}
            </div>
          </div>
        </aside>

        <section ref={mapRef} className={cn('order-2 min-w-0 overflow-hidden rounded-xl border bg-background lg:order-none lg:flex lg:h-[max(600px,73vh)] lg:flex-col', view !== 'map' && 'hidden')}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3 sm:px-4">
            <div className="flex items-baseline gap-2">
              <strong className="text-xl tabular-nums tracking-tight text-emerald-700">{percentage === null ? '—' : percentage + '%'}</strong>
              <span className="text-xs text-muted-foreground">
                {dateKey ? `已知日期的 ${known} 所高校中有 ${counts.during} 所在放假` : `已收录 ${records.length} 所高校校历`}
              </span>
              {festival && <span className="text-xs text-primary">{festival.name}</span>}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {COLLEGE_STATUSES.map((st) => (
                <span key={st} className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-full" style={{ background: COLLEGE_STATUS_COLORS[st] }} />
                  {COLLEGE_STATUS_LABELS[st]} <strong className="tabular-nums">{counts[st]}</strong>
                </span>
              ))}
            </div>
          </div>
          <HolidayTimeline key={academicYear + season + view} time={time} date={dateKey} start={start} end={end} />
          <div className="relative h-[54svh] min-h-[400px] overflow-hidden lg:h-auto lg:flex-1">
            <LeafletMap
              colleges={layers.colleges ? groups : []}
              visibleLayers={layers}
              geometryDate={time.geometryDate}
              showTwilight={showTwilight}
              visitor={visitor}
              activeCollegeKey={activeKey}
              onSelectCollege={(key) => setActiveKey(key || null)}
              focus={focus}
              tileProviderId={tileProviderId}
            />

            <LayerSwitcher
              className="absolute right-[68px] top-2 z-[500] sm:right-[88px]"
              layers={layers}
              onLayersChange={setLayers}
              showTwilight={showTwilight}
              onShowTwilightChange={setShowTwilight}
              tileProviderId={tileProviderId}
              onTileProviderChange={setTileProviderId}
              onLocate={handleLocate}
              locating={locating}
              hasVisitor={Boolean(visitor)}
              available={['colleges', 'terminator']}
            />

            <TimeSlider
              time={time}
              className="absolute bottom-2 right-2 top-2 z-[500] sm:bottom-3 sm:right-3 sm:top-3"
            />

            <Button
              asChild
              size="fab"
              className="absolute bottom-4 right-[68px] z-[500] sm:right-[92px]"
              title="上传或修改大学假期"
            >
              <Link href="/submit?type=college" aria-label="上传或修改大学假期">
                <Plus />
              </Link>
            </Button>

            {visitor || locateError ? (
              <div className="absolute bottom-2 left-2 z-[500] flex flex-col gap-1">
                {visitor ? (
                  <div className="flex items-center gap-2 rounded-full border bg-background/92 px-3 py-1 text-[11px] shadow backdrop-blur">
                    <span className="inline-block size-2 rounded-full bg-blue-600" />
                    <span>已定位</span>
                    <button
                      type="button"
                      onClick={() => setNearbyOnly((v) => !v)}
                      className="text-primary hover:underline"
                    >
                      {nearbyOnly ? `显示全部` : `${NEARBY_RADIUS_KM}km 内`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVisitor(null)
                        setNearbyOnly(false)
                      }}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="清除定位"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ) : null}
                {locateError ? (
                  <div className="rounded border bg-background/92 px-2 py-1 text-[11px] text-muted-foreground shadow backdrop-blur">
                    {locateError}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

        </section>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        排行与对比只统计所选学年已收录的非演示记录，天数包含首尾两天。报到、补考和校区差异见各校详情。
        <a className="ml-2 underline" href="/data/universities-2026.csv" download>下载全国高校名录（CSV）</a>
      </p>
    </div>
  )
}
