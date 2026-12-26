'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, ScaleControl, TileLayer, ZoomControl } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

import { Button } from '@/components/ui/button'
import { useTileProvider } from '@/hooks/use-tile-provider'
import { CHINA_CENTER, CHINA_ZOOM, MAP_MAX_BOUNDS } from '@/lib/geo'
import {
  DEFAULT_TILE_PROVIDER_ID,
  resolveTileProvider,
  tileLayerOptions,
} from '@/lib/tileProviders'
import type { CollegeGroup } from '@/lib/holidays'
import type { School } from '@/lib/types'

import { CollegeMarkers } from './college-markers'
import { HeatLayer } from './heat-layer'
import {
  MapAutoResize,
  MapClickToDeselect,
  MapFocus,
  PreloadCenterTiles,
  type MapFocusRequest,
} from './map-effects'
import { MapLoadingOverlay } from './map-loading-overlay'
import { SchoolMarkers } from './school-markers'
import { TerminatorLayer } from './terminator-layer'
import { VisitorMarker } from './visitor-marker'

export interface VisibleLayers {
  schools: boolean
  heat: boolean
  terminator: boolean
  colleges: boolean
}

interface LeafletMapProps {
  schools?: School[]
  colleges?: CollegeGroup[]
  /** [lat, lng, 权重] */
  heatPoints?: Array<[number, number, number]>
  visibleLayers: VisibleLayers
  /** 晨昏线使用的时刻（已量化到 5 秒） */
  geometryDate: Date | null
  showTwilight?: boolean
  visitor?: [number, number] | null
  activeSchool?: School | null
  onSelectSchool?: (id: string) => void
  activeCollegeKey?: string | null
  onSelectCollege?: (key: string) => void
  focus?: MapFocusRequest | null
  tileProviderId?: string
  /** 是否允许点击空白处取消选中（表单选点页不需要） */
  deselectOnMapClick?: boolean
  /** 覆盖默认视野 */
  center?: [number, number]
  zoom?: number
  className?: string
}

/**
 * 地图主体。
 *
 * 这个组件**只能通过 next/dynamic({ ssr: false }) 引入**：
 * Leaflet 在模块加载期就会访问 window，服务端渲染必然崩。
 * 引入点见 components/school-explorer.tsx 等客户端组件。
 */
export default function LeafletMap({
  schools = [],
  colleges = [],
  heatPoints = [],
  visibleLayers,
  geometryDate,
  showTwilight = true,
  visitor = null,
  activeSchool = null,
  onSelectSchool,
  activeCollegeKey = null,
  onSelectCollege,
  focus = null,
  tileProviderId,
  deselectOnMapClick = true,
  center = CHINA_CENTER,
  zoom = CHINA_ZOOM,
  className = 'h-full w-full',
}: LeafletMapProps) {
  // 底图配置：tileProviderId 通常是 'auto'，由 useTileProvider 在客户端测速后解析成最快的镜像。
  // 放在这里而不是页面组件里，是为了让首页地图、大学页地图、详情页小地图三处都自动受益。
  const requestedTileId = tileProviderId ?? DEFAULT_TILE_PROVIDER_ID
  const { providerId: resolvedTileId, detecting: detectingTile } =
    useTileProvider(requestedTileId)
  const tile = useMemo(() => resolveTileProvider(resolvedTileId), [resolvedTileId])

  /**
   * 瓦片失败降级。
   * 判据刻意设为「连续 4 张失败 **且** 一张都没成功过」：
   * 单张 404（地图边界瓦片）不该把整块底图判死，但一张都出不来就是真的不可用。
   */
  const [tileState, setTileState] = useState<'loading' | 'ok' | 'failed'>('loading')
  const [retryKey, setRetryKey] = useState(0)
  const errorCount = useRef(0)
  const anyLoaded = useRef(false)

  useEffect(() => {
    setTileState('loading')
    errorCount.current = 0
    anyLoaded.current = false
    // Some networks leave image requests pending indefinitely with no tileerror.
    const timer = window.setTimeout(() => {
      if (!anyLoaded.current) setTileState('failed')
    }, 6500)
    return () => window.clearTimeout(timer)
  }, [tile.resolvedUrl, retryKey])

  // 浏览器控制台提示：一旦误用了官方源，这里会明确警告
  useEffect(() => {
    if (tile.id === 'osm') {
      console.warn(
        '[zxssxsc] 当前底图为官方 tile.openstreetmap.org，国内会大面积加载失败。请在「图层」里改用 hot / osmfr / de / 天地图。',
      )
    }
    if (tile.missingKey) {
      console.warn('[zxssxsc] 天地图 Key 缺失，已自动回退到 OSM fr 镜像。')
    }
  }, [tile.id, tile.missingKey])

  const handleRetry = useCallback(() => setRetryKey((k) => k + 1), [])

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center}
        zoom={zoom}
        minZoom={3}
        maxZoom={19}
        maxBounds={MAP_MAX_BOUNDS}
        maxBoundsViscosity={0.85}
        zoomControl={false}
        attributionControl
        className={className}
        zoomAnimation
        worldCopyJump={false}
      >
        <TileLayer
          // key 变化时强制重建图层，用于「重试」
          key={`${tile.resolvedUrl}#${retryKey}`}
          {...tileLayerOptions(tile)}
          eventHandlers={{
            tileload: () => {
              anyLoaded.current = true
              // 函数式更新返回同一个值 → React 跳过重渲染，
              // 否则每一张瓦片加载完都会触发一次 render
              setTileState((s) => (s === 'ok' ? s : 'ok'))
            },
            tileerror: () => {
              errorCount.current += 1
              if (!anyLoaded.current && errorCount.current >= 4) setTileState('failed')
            },
          }}
        />

        {/* 预热中心 z+1 的瓦片，让「滚轮放大」这一步命中缓存 */}
        <PreloadCenterTiles
          urlTemplate={tile.resolvedUrl}
          subdomains={tile.subdomains}
          maxZoom={tile.maxNativeZoom}
        />

        <ZoomControl position={onSelectCollege && !onSelectSchool ? 'topleft' : 'bottomright'} />
        <ScaleControl position="bottomleft" imperial={false} />

        <MapAutoResize />

        {visibleLayers.terminator && geometryDate ? (
          <TerminatorLayer date={geometryDate} visible showTwilight={showTwilight} />
        ) : null}

        {visibleLayers.heat ? <HeatLayer points={heatPoints} visible /> : null}

        {visibleLayers.schools && onSelectSchool ? (
          <SchoolMarkers
            schools={schools}
            activeSchool={activeSchool}
            onSelect={onSelectSchool}
            onDeselect={() => onSelectSchool('')}
          />
        ) : null}

        {visibleLayers.colleges && onSelectCollege ? (
          <CollegeMarkers
            groups={colleges}
            activeKey={activeCollegeKey}
            onSelect={onSelectCollege}
          />
        ) : null}

        {visitor ? <VisitorMarker position={visitor} /> : null}

        <MapFocus focus={focus} />
        {deselectOnMapClick && onSelectSchool ? (
          <MapClickToDeselect onDeselect={() => onSelectSchool('')} />
        ) : null}
      </MapContainer>

      <MapLoadingOverlay
        visible={tileState === 'loading'}
        label={detectingTile ? '正在选择底图…' : '正在加载地图…'}
      />
      {tileState === 'failed' && (
        <div role="status" className="absolute bottom-10 left-3 z-[450] max-w-[calc(100%-100px)] rounded-lg border bg-background/95 p-3 text-xs shadow-md">
          <p className="font-semibold">底图暂时未加载，仍可点选学校标记。</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" onClick={handleRetry}>重试底图</Button>
            <a className="text-primary underline" href="/lite">轻量版校历</a>
          </div>
        </div>
      )}
    </div>
  )
}
