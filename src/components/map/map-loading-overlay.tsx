'use client'

import { useEffect, useState } from 'react'

import { LoadingSpinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

interface MapLoadingOverlayProps {
  visible: boolean
  label: string
  /** 延迟多少毫秒才真正显示，用于躲开「一闪而过」 */
  delayMs?: number
  className?: string
}

/**
 * 地图区域加载覆盖层。
 *
 * 解决的具体问题：瓦片还没到的时候地图容器是一片空白（底色），
 * 用户不知道是在加载还是坏了。
 *
 * 两个细节：
 *  1. **延迟显示**。本地/快网下瓦片几十毫秒就回来了，立刻显示 spinner
 *     会造成「闪一下」，比不显示更难受。默认等 250ms 还处于加载中才显示。
 *  2. 不拦截交互，用户可以随时操作外层的图层选择器。
 */
export function MapLoadingOverlay({
  visible,
  label,
  delayMs = 250,
  className,
}: MapLoadingOverlayProps) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!visible) {
      setShow(false)
      return
    }
    const timer = window.setTimeout(() => setShow(true), delayMs)
    return () => window.clearTimeout(timer)
  }, [visible, delayMs])

  if (!show) return null

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 z-[400] flex flex-col items-center justify-center gap-3',
        'bg-background/65 backdrop-blur-[2px]',
        className,
      )}
    >
      <LoadingSpinner label={label} size="lg" />
      <p className="max-w-[80%] text-center text-xs text-muted-foreground">
        底图加载较慢时，可以先查看轻量版校历。
      </p>
    </div>
  )
}
