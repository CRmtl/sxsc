'use client'

// Independent of the normal layout, its stylesheet and the Leaflet bundle.
export default function GlobalError() {
  return (
    <html lang="zh-CN">
      <body style={{ margin: '12vh auto', padding: 24, maxWidth: 520, fontFamily: 'system-ui, sans-serif', color: '#1e293b' }}>
        <h1 style={{ fontSize: 22 }}>页面暂时无法显示</h1>
        <p>你可以重新加载，或直接查看不需要地图的公开校历。</p>
        <a href="/lite">打开轻量版校历</a>
        <button style={{ marginLeft: 18, padding: '6px 12px' }} onClick={() => window.location.reload()}>重新加载</button>
      </body>
    </html>
  )
}
