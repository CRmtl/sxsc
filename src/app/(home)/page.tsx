import { FaqSection } from '@/components/faq-section'
import { SchoolExplorer } from '@/components/school-explorer'
import { getDataMode } from '@/lib/data-source'
import { initialCollegeMap, readMapSchools } from '@/lib/map-data'

// 数据来自数据库或 mock 存储，必须每次请求实时取，不能静态化
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const dataMode = getDataMode()
  const schools = dataMode === 'mock' ? (await readMapSchools()).rows : []
  const college = await initialCollegeMap()

  return (
    <>
      <SchoolExplorer
        initialSchools={schools}
        initialCollege={college}
        dataMode={dataMode}
      />
      {/* 常见问题放在所有既有区块之后，锚点 id="faq" 供顶栏链接跳转 */}
      <FaqSection />
    </>
  )
}
