/**
 * 大学放假状态的展示色。
 *
 * 这个常量**必须**住在不依赖 Leaflet 的模块里。
 * 早先它放在 components/map/college-markers.tsx，而那个文件顶层有
 * `import L from 'leaflet'`（Leaflet 在模块求值期就会访问 window）。
 * 结果任何「值导入」该常量的服务端组件都会连带把 Leaflet 拉进 SSR 包，
 * 直接 `ReferenceError: window is not defined`，导致首页 500。
 *
 * 结论：地图图层文件只能被 'use client' 组件**动态**引入，
 * 其中可复用的纯数据/常量要单独抽出来。
 */

import type { CollegeStatus } from './types'

export const COLLEGE_STATUS_COLORS: Record<CollegeStatus, string> = {
  before: '#d97706',
  during: '#059669',
  after: '#2563eb',
  unknown: '#94a3b8',
}

export const COLLEGE_STATUSES: CollegeStatus[] = ['during', 'before', 'after', 'unknown']
